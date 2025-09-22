/**
 * Braintrust Exporter for Mastra AI Tracing
 *
 * This exporter sends tracing data to Braintrust for AI observability.
 * Root spans become top-level Braintrust spans (no trace wrapper).
 * Events are handled as zero-duration spans with matching start/end times.
 */
import type { AITracingExporter, AITracingEvent } from '@mastra/core/ai-tracing';
export interface BraintrustExporterConfig {
    /** Braintrust API key */
    apiKey?: string;
    /** Optional custom endpoint */
    endpoint?: string;
    /** Braintrust project name (default: 'mastra-tracing') */
    projectName?: string;
    /** Logger level for diagnostic messages (default: 'warn') */
    logLevel?: 'debug' | 'info' | 'warn' | 'error';
    /** Support tuning parameters */
    tuningParameters?: Record<string, any>;
}
export declare class BraintrustExporter implements AITracingExporter {
    name: string;
    private traceMap;
    private logger;
    private config;
    constructor(config: BraintrustExporterConfig);
    exportEvent(event: AITracingEvent): Promise<void>;
    private handleSpanStarted;
    private handleSpanUpdateOrEnd;
    private handleEventSpan;
    private initLogger;
    private getSpanData;
    private getBraintrustParent;
    private buildSpanPayload;
    shutdown(): Promise<void>;
}
//# sourceMappingURL=ai-tracing.d.ts.map