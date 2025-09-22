import { Agent } from "@mastra/core/agent";
import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { openai } from "@ai-sdk/openai";

// Simple calculator tool
const calculator = createTool({
    id: "calculator",
    description: "Add two numbers",
    inputSchema: z.object({ a: z.number(), b: z.number() }),
    outputSchema: z.object({ result: z.number() }),
    execute: async ({ context }) => ({ result: context.a + context.b }),
  });

const agent = new Agent({
  name: "Tooling Agent",
  instructions: "Use tools when helpful.",
  model: openai("gpt-4o-mini"),
  tools: { calculator },
});

async function main() {
  // Use generateVNext (AI SDK v5 method) with tools
  const res = await agent.generateVNext(
    "What is 21 + 21? Use tools if needed.",
  );
  console.log(res?.text ?? res);

  // Use streamVNext for streaming responses
  const stream = await agent.streamVNext(
    "What is 21 + 21? Use tools if needed.",
  );
  console.log(await stream.text);
}

main();