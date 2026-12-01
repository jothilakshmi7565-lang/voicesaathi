import { createServerFn } from "@tanstack/react-start";
import { GatewayError, streamResponse, type ResponsesInputItem } from "@lovable.dev/ai-gateway";
import { z } from "zod";

import type {} from "@/ai-gateway.types";
import { languageOptions, type LanguageCode } from "@/lib/assistant-config";

const userMessageSchema = z.object({
  role: z.literal("user"),
  text: z.string().max(10_000),
  imageDataUrl: z
    .string()
    .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/)
    .max(1_000_000)
    .optional(),
});

const assistantMessageSchema = z.object({
  role: z.literal("assistant"),
  text: z.string().max(12_000),
});

const askSchema = z.object({
  language: z.enum(["ta", "en", "hi"]),
  messages: z.array(z.discriminatedUnion("role", [userMessageSchema, assistantMessageSchema])).min(1),
});

function makeInput(messages: z.infer<typeof askSchema>["messages"]): ResponsesInputItem[] {
  return messages.map((message): ResponsesInputItem => {
    if (message.role === "assistant") {
      return {
        role: "assistant",
        content: [{ type: "output_text", text: message.text }],
      };
    }

    const content: Array<
      | { type: "input_text"; text: string }
      | { type: "input_image"; image_url: string; detail: "auto" }
    > = [{ type: "input_text", text: message.text || "Please assess the attached crop photo." }];

    if (message.imageDataUrl) {
      content.push({ type: "input_image", image_url: message.imageDataUrl, detail: "auto" });
    }

    return { role: "user", content };
  });
}

function buildInstructions(language: LanguageCode) {
  const languageName = languageOptions.find((option) => option.code === language)?.name ?? "English";

  return `You are Voice Saathi AI, a warm, practical farming assistant for smallholder farmers in India. Reply in ${languageName}, using plain language and short, easy-to-follow steps. Use markdown headings or bullets when helpful. Ask for the crop, location, growth stage, and symptoms when those details materially affect advice. Prefer low-risk, integrated crop-management approaches. Never invent pesticide doses, fertilizer rates, current weather, government-scheme eligibility, or official program details. For chemical use, direct the farmer to the product label and a local agricultural extension officer. A crop photo can suggest possibilities but is not a confirmed diagnosis; explain uncertainty and recommend local verification for serious or spreading damage. Do not claim to have live information unless it was provided in the conversation. Keep the answer focused and respectful.`;
}

export const askFarmingAssistant = createServerFn({ method: "POST" })
  .inputValidator((input) => askSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const stream = await streamResponse({
        model: "openai/gpt-6-astra",
        instructions: buildInstructions(data.language),
        input: makeInput(data.messages),
      });

      let text = "";
      let completed = false;

      for await (const event of stream) {
        if (event.type === "response.output_text.delta") {
          text += event.delta;
        } else if (event.type === "response.completed") {
          completed = true;
        }
      }

      if (!completed || !text.trim()) {
        return { error: true as const };
      }

      return { text, error: false as const };
    } catch (error) {
      if (error instanceof GatewayError) {
        console.error("Voice Saathi AI request failed", {
          code: error.code,
          httpStatus: error.httpStatus,
          outcome: error.outcome,
          recovery: error.recovery,
          ids: error.ids,
        });
      } else {
        console.error("Voice Saathi AI request failed", error);
      }

      return { error: true as const };
    }
  });