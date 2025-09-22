import { Mastra } from '@mastra/core/mastra';
import { LibSQLStore } from '@mastra/libsql';
import { demoAgent } from './agent';
import * as dotenv from 'dotenv';
import { BraintrustExporter } from '@mastra/braintrust';

// Load environment variables
dotenv.config();

export const mastra = new Mastra({
  agents: { demoAgent },
  storage: new LibSQLStore({
    // File-based storage to persist telemetry and tool call data
    url: 'file:../mastra.db',
  }),
  observability: {
    configs: {
      braintrust: {
        serviceName: 'ken-mastra-project',
        exporters: [
          new BraintrustExporter(
            {
              apiKey: process.env.BRAINTRUST_API_KEY,
              projectName: 'ken-mastra-project',
            }
          )
        ]
      },
    },
  },
});

export async function initializeMastra() {
  console.log('Mastra initialized successfully');
}
