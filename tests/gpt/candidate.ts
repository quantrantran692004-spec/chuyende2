import { intercept } from "@/lib/chatbot/brain/gpt";
import { understand } from "@/lib/chatbot/brain/understand";
import { baseline, type Plan } from "./measure";

export const candidate: Plan = async (text, world, memory) => {
  const result = intercept(text, world.role, memory, await understand(text, world, memory));
  return result ? [{ kind: "say", said: result.said }] : baseline(text, world, memory);
};
