// src/inngest/functions.ts
import { inngest } from "./client";
import { openai, createAgent, createTool, createNetwork, Tool, Message, createState } from "@inngest/agent-kit";
import { Sandbox } from "@e2b/code-interpreter";
import { getSandbox, lastAssistantTextMessageContent } from "./utils";
import { z } from "zod";
import { FRAGMENT_TITLE_PROMPT, PROMPT, RESPONSE_PROMPT } from "@/prompts";
import { prisma } from "@/lib/db";

interface AgentState {
  summary: string,
  files: { [path: string]: string }
};

export const processTask = inngest.createFunction(
  { id: "process-task" },
  { event: "app/task.created" },
  async ({ event, step }) => {

    // 1. Create a NEW sandbox with public traffic enabled
    const { sandboxId, sandboxUrl } = await step.run(
    "create-public-sandbox-v4",
    async () => {
      const sandbox = await Sandbox.create("anass-project-8095/nextjs-app", {
        network: {
          allowPublicTraffic: true,
        },
      });

      const sandboxId = sandbox.sandboxId;
      const sandboxUrl = `https://${sandbox.getHost(3000)}`;

      console.log("New sandbox:", sandboxId);
      console.log("Sandbox URL:", sandboxUrl);
      console.log("Traffic access token:", sandbox.trafficAccessToken);

      return {
        sandboxId,
        sandboxUrl,
      };
    }
  );
    const previousMessages = await step.run("get-previous-messages", async () => {
      const formattedMessages: Message[] = [];
      const messages = await prisma.message.findMany({
        where: {
          projectId: event.data.projectId,
        },
        orderBy: {
          createdAt: "desc"
        }
      })

      for (const message of messages) {
        formattedMessages.push({
          type: "text",
          role: message.role === "ASSISTANT" ? "assistant" : "user",
          content: message.content
        })
      }
      return formattedMessages;
    } )

    const state = createState<AgentState>({
      summary: "",
      files: {}
    },
    {
      messages: previousMessages
    }
    )

    // 2. Summarize the provided text
    const codeAgent = createAgent<AgentState>({
      name: "code-agent",
      system: PROMPT,
      description: "And expert coding agent",
      model: openai({
        model: "meta/muse-spark-1.3-contributor",
        baseUrl: "https://openrouter.ai/api/v1",
        apiKey: process.env.OPENROUTER_API_KEY,
        defaultParameters: {
          temperature: 0.1
        }
      }),
      tools: [
        createTool({
          name: "terminal",
          description: "Use the terminal to run commands",
          parameters: z.object({
            command: z.string(),
          }),
          handler: async ({ command }, { step }: Tool.Options<AgentState>) =>{
            return await step?.run("terminal", async () =>{
              const buffers = { stdout: "", stderr: "" };

              try{
                const sandbox = await getSandbox(sandboxId);
                const result = await sandbox.commands.run(command, {
                  onStdout: (data: string) => {
                    buffers.stdout += data;
                  },
                  onStderr: (data: string) => {
                    buffers.stderr += data;
                  }
                });
                return result.stdout;
              } catch (e) {
                console.error(
                  `Command failed: ${e} \nstdout: ${buffers.stdout} \nstderr: ${buffers.stderr}`
                );
                return `Command failed: ${e} \nstdout: ${buffers.stdout} \nstderr: ${buffers.stderr}`
              }
            })
          }
        })
      ,
      createTool({
        name: "createOrUpdateFiles",
        description: "Create or update files in the sandbox",
        parameters: z.object({
          files: z.array(
            z.object({
              path: z.string(),
              content: z.string(),
            })
          )
        }),
        handler: async (
          { files },
          { step, network }
        ) => {
          const newFiles = await step?.run("createOrUpdateFiles", async () => {
            try{
              const updatedFiles = network.state.data.files || {};
              const sandbox = await getSandbox(sandboxId);
              for (const file of files) {
                await sandbox.files.write(file.path, file.content);
                updatedFiles[file.path] = file.content;
              }
              return updatedFiles;

            }catch (e) {
              return "Error: " + e;
            }
          });
          if (typeof newFiles === "object") {
            network.state.data.files = newFiles;
          }
        }
      }),
      createTool({
        name: "readFiles",
        description: "Read files from the sandbox",
        parameters: z.object({
          files: z.array(z.string())
        }),
        handler: async ({ files }, { step }) => {
          return await step?.run("readFiles", async () => {
            try{
              const sandbox = await getSandbox(sandboxId);
              const contents = [];
              for (const file of files) {
                const content = await sandbox.files.read(file);
                contents.push({ path: file, content })
              }
              return JSON.stringify(contents);
            } catch (e) {
              return "Error: " + e;
            }
          })
        }
      })
    ],
    lifecycle: {
      onResponse: async ({ result, network }) => {
         const lastAssistantMessageText = lastAssistantTextMessageContent(result);
         if (lastAssistantMessageText && network) {
          if (lastAssistantMessageText.includes("<task_summary>")) {
            network.state.data.summary = lastAssistantMessageText;
          }
         }
         return result;
      }
    }
    });
    
    const network = createNetwork<AgentState>({
      name: "coding-agent-network",
      agents: [codeAgent],
      maxIter: 40,
      defaultState: state,
      router: async ({ network }) => {
        const summary = network.state.data.summary;
        if (summary) {
          return;
        }
        return codeAgent;
      },
    })

    const result = await network.run(event.data.value, { state });
    console.log("iterations used:", result.state.results.length);
    const lastOut = result.state.results.at(-1)?.output;
    console.log("last output:", JSON.stringify(lastOut, null, 2));
    const fragmentTitleGenerator = createAgent({
      name: "fragment-title-generator",
      description: "A fragment title generator",
      system: FRAGMENT_TITLE_PROMPT,
      model: openai({
        model: "nvidia/nemotron-3-ultra-550b-a55b:free",
        baseUrl: "https://openrouter.ai/api/v1",
        apiKey: process.env.OPENROUTER_API_KEY,
        defaultParameters: {
          temperature: 0.1
        }
      })
    })

    const responseGenerator = createAgent({
      name: "response-generator",
      description: "A response generator",
      system: RESPONSE_PROMPT,
      model: openai({
        model: "nvidia/nemotron-3-ultra-550b-a55b:free",
        baseUrl: "https://openrouter.ai/api/v1",
        apiKey: process.env.OPENROUTER_API_KEY,
        defaultParameters: {
          temperature: 0.1
        }
      })
    })
    const { output: fragmentTitleOutput } = await fragmentTitleGenerator.run(result.state.data.summary)
    const { output: responseOutput } = await responseGenerator.run(result.state.data.summary)
    
    const generateFragmentTitle = () => {
      if (fragmentTitleOutput[0].type != "text") {
        return "Fragment"
      }
      if (Array.isArray(fragmentTitleOutput[0].content)) {
        return fragmentTitleOutput[0].content.map((txt) => txt).join("")
      } else {
        return fragmentTitleOutput[0].content
      }
    }

    const generateResponse = () => {
      console.log("summary:", JSON.stringify(result.state.data.summary));
      console.log("files:", Object.keys(result.state.data.files || {}));
      console.log("results:", JSON.stringify(result.state.results?.map(r => r.output), null, 2));
      if (responseOutput[0].type != "text") {
        return "Here you go"
      }
      if (Array.isArray(responseOutput[0].content)) {
        return responseOutput[0].content.map((txt) => txt).join("")
      } else {
        return responseOutput[0].content
      }
    }
    
    const isError = !result.state.data.summary || Object.keys(result.state.data.files || {}).length === 0;
    await step.run("save-result", async () => {
      if (isError) {
        return await prisma.message.create({
          data: {
            projectId: event.data.projectId,
            content: "Something went wrong. Please try again",
            role: "ASSISTANT",
            type: "ERROR",
          }
        })
      }
      return await prisma.message.create({
        data: {
          projectId: event.data.projectId,
          content: generateResponse(),
          role: "ASSISTANT",
          type: "RESULT",
          fragment: {
            create: {
              sandboxUrl: sandboxUrl,
              title: generateFragmentTitle(),
              files: result.state.data.files,
            }
          }
        }
      })
    })
    // 3. Return the result
    return {
      result,
      sandboxId,
      sandboxUrl,
    };
  }
);