import { mastra } from "./mastra/index";
import * as dotenv from "dotenv";

// Load environment variables
dotenv.config();

async function testAgent() {
  try {
    console.log("Testing Demo Agent...\n");

    // Use the raw Mastra agent to keep AI SDK v5 (VNext) model compatibility.
    // Braintrust's wrapMastraAgent currently replaces the model with a V1 wrapper,
    // which breaks generateVNext/streamVNext. If you need Braintrust logging,
    // use the legacy methods (generate/stream) or wrap only after testing.
    const demoAgent = mastra.getAgent("demoAgent");

    // // Test 1: Weather query
    // console.log('Test 1: Weather Query');
    // console.log('Message: "What\'s the weather in London?"');
    // const weatherResponse = await demoAgent.generateVNext("What's the weather in London?");
    // console.log('Response:', weatherResponse.text);
    // console.log('\n---\n');

    // // Test 2: Calculator query
    // console.log('Test 2: Calculator Query');
    // console.log('Message: "Calculate 25 multiplied by 4"');
    // const calcResponse = await demoAgent.generateVNext("Calculate 25 multiplied by 4");
    // console.log('Response:', calcResponse.text);
    // console.log('\n---\n');

    // Test 3: Combined query
    console.log("Test 3: Combined Query");
    console.log(
      'Message: "What\'s the weather in Paris and calculate 15 + 27?"'
    );
    const combinedResponse = await demoAgent.generateVNext(
      "What's the weather in Paris and calculate 15 + 27?",
    );
    console.log("Response:", combinedResponse.text);
    const streamedResponse = await demoAgent.streamVNext(
      "What's the weather in Paris and calculate 15 + 27?",
    );
    const text = await streamedResponse.text;
    console.log("Streamed Response:", text);
  } catch (error) {
    console.error("Error testing agent:", error);
  }
}

// Run the test
testAgent();
