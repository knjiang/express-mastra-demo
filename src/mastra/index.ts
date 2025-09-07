import { Mastra } from '@mastra/core/mastra';
import { LibSQLStore } from '@mastra/libsql';
import { demoAgent } from './agent';
import * as dotenv from 'dotenv';
import { BraintrustExporter } from '@mastra/braintrust';
import { initLogger } from 'braintrust';

// Load environment variables
dotenv.config();

initLogger({
  projectName: "my-ai-project",
})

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
