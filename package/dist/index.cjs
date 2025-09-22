'use strict';

var aiTracing = require('@mastra/core/ai-tracing');
var logger = require('@mastra/core/logger');
var braintrust = require('braintrust');

// src/ai-tracing.ts

// src/metrics.ts
function normalizeUsageMetrics(llmAttr) {
  const metrics = {};
  if (llmAttr.usage?.inputTokens !== void 0) {
    metrics.prompt_tokens = llmAttr.usage?.inputTokens;
  } else if (llmAttr.usage?.promptTokens !== void 0) {
    metrics.prompt_tokens = llmAttr.usage?.promptTokens;
  }
  if (llmAttr.usage?.outputTokens !== void 0) {
    metrics.completion_tokens = llmAttr.usage?.outputTokens;
  } else if (llmAttr.usage?.completionTokens !== void 0) {
    metrics.completion_tokens = llmAttr.usage?.completionTokens;
  }
  if (llmAttr.usage?.totalTokens !== void 0) {
    metrics.tokens = llmAttr.usage?.totalTokens;
  }
  if (llmAttr.usage?.reasoningTokens !== void 0) {
    metrics.completion_reasoning_tokens = llmAttr.usage?.reasoningTokens;
  }
  if (llmAttr.usage?.promptCacheHitTokens !== void 0) {
    metrics.prompt_cached_tokens = llmAttr.usage?.promptCacheHitTokens;
  }
  if (llmAttr.usage?.promptCacheMissTokens !== void 0) {
    metrics.prompt_cache_creation_tokens = llmAttr.usage?.promptCacheMissTokens;
  }
  return metrics;
}

// src/ai-tracing.ts
var DEFAULT_SPAN_TYPE = "task";
var SPAN_TYPE_EXCEPTIONS = {
  [aiTracing.AISpanType.LLM_GENERATION]: "llm",
  [aiTracing.AISpanType.LLM_CHUNK]: "llm",
  [aiTracing.AISpanType.TOOL_CALL]: "tool",
  [aiTracing.AISpanType.MCP_TOOL_CALL]: "tool",
  [aiTracing.AISpanType.WORKFLOW_CONDITIONAL_EVAL]: "function",
  [aiTracing.AISpanType.WORKFLOW_WAIT_EVENT]: "function"
};
function mapSpanType(spanType) {
  return SPAN_TYPE_EXCEPTIONS[spanType] ?? DEFAULT_SPAN_TYPE;
}
var BraintrustExporter = class {
  name = "braintrust";
  traceMap = /* @__PURE__ */ new Map();
  logger;
  config;
  constructor(config) {
    this.logger = new logger.ConsoleLogger({ level: config.logLevel ?? "warn" });
    if (!config.apiKey) {
      this.logger.error("BraintrustExporter: Missing required credentials, exporter will be disabled", {
        hasApiKey: !!config.apiKey
      });
      this.config = null;
      return;
    }
    this.config = config;
  }
  async exportEvent(event) {
    if (!this.config) {
      return;
    }
    if (event.exportedSpan.isEvent) {
      await this.handleEventSpan(event.exportedSpan);
      return;
    }
    switch (event.type) {
      case "span_started":
        await this.handleSpanStarted(event.exportedSpan);
        break;
      case "span_updated":
        await this.handleSpanUpdateOrEnd(event.exportedSpan, false);
        break;
      case "span_ended":
        await this.handleSpanUpdateOrEnd(event.exportedSpan, true);
        break;
    }
  }
  async handleSpanStarted(span) {
    if (span.isRootSpan) {
      await this.initLogger(span);
    }
    const method = "handleSpanStarted";
    const spanData = this.getSpanData({ span, method });
    if (!spanData) {
      return;
    }
    if (!span.isEvent) {
      spanData.activeIds.add(span.id);
    }
    const braintrustParent = this.getBraintrustParent({ spanData, span, method });
    if (!braintrustParent) {
      return;
    }
    const payload = this.buildSpanPayload(span);
    const braintrustSpan = braintrustParent.startSpan({
      name: span.name,
      type: mapSpanType(span.type),
      ...payload
    });
    spanData.spans.set(span.id, braintrustSpan);
  }
  async handleSpanUpdateOrEnd(span, isEnd) {
    const method = isEnd ? "handleSpanEnd" : "handleSpanUpdate";
    const spanData = this.getSpanData({ span, method });
    if (!spanData) {
      return;
    }
    const braintrustSpan = spanData.spans.get(span.id);
    if (!braintrustSpan) {
      this.logger.warn("Braintrust exporter: No Braintrust span found for span update/end", {
        traceId: span.traceId,
        spanId: span.id,
        spanName: span.name,
        spanType: span.type,
        isRootSpan: span.isRootSpan,
        parentSpanId: span.parentSpanId,
        method
      });
      return;
    }
    braintrustSpan.log(this.buildSpanPayload(span));
    if (isEnd) {
      if (span.endTime) {
        braintrustSpan.end({ endTime: span.endTime.getTime() / 1e3 });
      } else {
        braintrustSpan.end();
      }
      if (!span.isEvent) {
        spanData.activeIds.delete(span.id);
      }
      if (spanData.activeIds.size === 0) {
        this.traceMap.delete(span.traceId);
      }
    }
  }
  async handleEventSpan(span) {
    if (span.isRootSpan) {
      this.logger.debug("Braintrust exporter: Creating logger for event", {
        traceId: span.traceId,
        spanId: span.id,
        spanName: span.name,
        method: "handleEventSpan"
      });
      await this.initLogger(span);
    }
    const method = "handleEventSpan";
    const spanData = this.getSpanData({ span, method });
    if (!spanData) {
      return;
    }
    const braintrustParent = this.getBraintrustParent({ spanData, span, method });
    if (!braintrustParent) {
      return;
    }
    const payload = this.buildSpanPayload(span);
    const braintrustSpan = braintrustParent.startSpan({
      name: span.name,
      type: mapSpanType(span.type),
      startTime: span.startTime.getTime() / 1e3,
      ...payload
    });
    braintrustSpan.end({ endTime: span.startTime.getTime() / 1e3 });
  }
  async initLogger(span) {
    const logger = await braintrust.initLogger({
      projectName: this.config.projectName ?? "mastra-tracing",
      apiKey: this.config.apiKey,
      appUrl: this.config.endpoint,
      ...this.config.tuningParameters
    });
    this.traceMap.set(span.traceId, { logger, spans: /* @__PURE__ */ new Map(), activeIds: /* @__PURE__ */ new Set() });
  }
  getSpanData(options) {
    const { span, method } = options;
    if (this.traceMap.has(span.traceId)) {
      return this.traceMap.get(span.traceId);
    }
    this.logger.warn("Braintrust exporter: No span data found for span", {
      traceId: span.traceId,
      spanId: span.id,
      spanName: span.name,
      spanType: span.type,
      isRootSpan: span.isRootSpan,
      parentSpanId: span.parentSpanId,
      method
    });
  }
  getBraintrustParent(options) {
    const { spanData, span, method } = options;
    const parentId = span.parentSpanId;
    if (!parentId) {
      return spanData.logger;
    }
    if (spanData.spans.has(parentId)) {
      return spanData.spans.get(parentId);
    }
    if (parentId && !spanData.spans.has(parentId)) {
      return spanData.logger;
    }
    this.logger.warn("Braintrust exporter: No parent data found for span", {
      traceId: span.traceId,
      spanId: span.id,
      spanName: span.name,
      spanType: span.type,
      isRootSpan: span.isRootSpan,
      parentSpanId: span.parentSpanId,
      method
    });
  }
  buildSpanPayload(span) {
    const payload = {};
    if (span.input !== void 0) {
      payload.input = span.input;
    }
    if (span.output !== void 0) {
      payload.output = span.output;
    }
    payload.metrics = {};
    payload.metadata = {
      spanType: span.type,
      ...span.metadata
    };
    const attributes = span.attributes ?? {};
    if (span.type === aiTracing.AISpanType.LLM_GENERATION) {
      const llmAttr = attributes;
      if (llmAttr.model !== void 0) {
        payload.metadata.model = llmAttr.model;
      }
      if (llmAttr.provider !== void 0) {
        payload.metadata.provider = llmAttr.provider;
      }
      payload.metrics = normalizeUsageMetrics(llmAttr);
      if (llmAttr.parameters !== void 0) {
        payload.metadata.modelParameters = llmAttr.parameters;
      }
      const otherAttributes = aiTracing.omitKeys(attributes, ["model", "usage", "parameters"]);
      payload.metadata = {
        ...payload.metadata,
        ...otherAttributes
      };
    } else {
      payload.metadata = {
        ...payload.metadata,
        ...attributes
      };
    }
    if (span.errorInfo) {
      payload.error = span.errorInfo.message;
      payload.metadata.errorDetails = span.errorInfo;
    }
    if (Object.keys(payload.metrics).length === 0) {
      delete payload.metrics;
    }
    console.log("payload", JSON.stringify(payload, null, 2));
    return payload;
  }
  async shutdown() {
    if (!this.config) {
      return;
    }
    for (const [_traceId, spanData] of this.traceMap) {
      for (const [_spanId, span] of spanData.spans) {
        span.end();
      }
    }
    this.traceMap.clear();
  }
};

exports.BraintrustExporter = BraintrustExporter;
//# sourceMappingURL=index.cjs.map
//# sourceMappingURL=index.cjs.map