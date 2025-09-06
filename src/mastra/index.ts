import { Mastra } from '@mastra/core/mastra';
import { SensitiveDataFilter } from '@mastra/core/ai-tracing';
import { LibSQLStore } from '@mastra/libsql';
import { demoAgent } from './agent';
import * as dotenv from 'dotenv';
import { BraintrustExporter } from '@mastra/braintrust';

// Load environment variables
dotenv.config();

// Optional: prune verbose or circular fields from span input/output
class OutputSanitizer {
  name = 'output-sanitizer';
  private readonly MAX_STRING = 10_000; // keep outputs manageable

  // Remove obviously problematic fields and ensure JSON-serializable structure
  private deepSanitize(value: any, seen = new WeakSet()): any {
    if (value === null || value === undefined) return value;
    const t = typeof value;
    if (t === 'string') return value.length > this.MAX_STRING ? value.slice(0, this.MAX_STRING) + '…' : value;
    if (t === 'number' || t === 'boolean') return value;
    if (t === 'function' || t === 'symbol') return undefined;
    if (t === 'object') {
      if (seen.has(value)) return '[Circular Reference]';
      seen.add(value);

      // Drop known noisy keys
      const DROP_KEYS = new Set(['steps', 'currentSpan']);

      if (Array.isArray(value)) {
        return value.map((v) => this.deepSanitize(v, seen));
      }

      const out: Record<string, any> = {};
      for (const k of Object.keys(value)) {
        if (DROP_KEYS.has(k)) continue;
        const v = (value as any)[k];
        out[k] = this.deepSanitize(v, seen);
      }
      return out;
    }
    try {
      return JSON.parse(JSON.stringify(value));
    } catch {
      return String(value);
    }
  }

  process(span: any) {
    const sanitized = { ...span };
    sanitized.input = this.deepSanitize(span.input);
    sanitized.output = this.deepSanitize(span.output);
    sanitized.attributes = this.deepSanitize(span.attributes);
    sanitized.metadata = this.deepSanitize(span.metadata);
    sanitized.errorInfo = this.deepSanitize(span.errorInfo);
    return sanitized;
  }
  async shutdown() {}
}

export const mastra = new Mastra({
  agents: { demoAgent },
  storage: new LibSQLStore({
    // File-based storage to persist telemetry and tool call data
    url: 'file:../mastra.db',
  }),
  observability: {
    instances: {
      braintrust: {
        serviceName: 'my-service',
        // Add processors to sanitize circular refs and sensitive data
        processors: [
          new SensitiveDataFilter(),
          new OutputSanitizer(),
        ],
        exporters: [
          new BraintrustExporter({
            apiKey: process.env.BRAINTRUST_API_KEY ?? '',
            endpoint: process.env.OTEL_EXPORTER_OTLP_ENDPOINT,
            logLevel: 'debug',
          }),
        ],
      },
    },
  },

});

export async function initializeMastra() {
  console.log('Mastra initialized successfully');
}
