import { z } from "zod";

export const knowledgeNodeSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().min(1).max(500),
  evidence: z.string().min(1).max(1_000),
});

export const knowledgeEdgeSchema = z.object({
  from: z.string().min(1).max(120),
  to: z.string().min(1).max(120),
  relation: z.string().min(1).max(120),
  evidence: z.string().min(1).max(1_000),
});

export const extractionResultSchema = z.object({
  summary: z.string().min(1).max(1_000),
  nodes: z.array(knowledgeNodeSchema).max(30),
  edges: z.array(knowledgeEdgeSchema).max(50),
});

export type ExtractionResult = z.infer<typeof extractionResultSchema>;

export const connectionSuggestionSchema = z.object({
  from: z.string().min(1).max(120),
  to: z.string().min(1).max(120),
  relation: z.string().min(1).max(120),
  reason: z.string().min(1).max(1_000),
});

export const connectionResultSchema = z.object({
  summary: z.string().min(1).max(1_000),
  suggestions: z.array(connectionSuggestionSchema).max(12),
});

export type ConnectionResult = z.infer<typeof connectionResultSchema>;
