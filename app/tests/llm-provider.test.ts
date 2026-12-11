import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {extractKnowledge,llmConfig} from "@/lib/ai/provider";
const native=vi.hoisted(()=>vi.fn());vi.mock("@/lib/ai/gemini",()=>({extractKnowledge:native}));
const result={summary:"fixture",nodes:[{name:"A",description:"fixture",evidence:"fixture"}],edges:[]};
beforeEach(()=>{vi.stubEnv("LLM_API_KEY","test-only-secret");vi.stubEnv("LLM_MODEL","test-model");vi.stubEnv("LLM_PROVIDER","openai");});
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();vi.clearAllMocks();});
it.each(["openai","anthropic","openai-compatible"])("uses only the explicitly selected %s endpoint and validates JSON",async provider=>{
 vi.stubEnv("LLM_PROVIDER",provider);if(provider==="openai-compatible")vi.stubEnv("LLM_BASE_URL","https://compatible.example/v1/");
 const fetcher=vi.fn().mockResolvedValue(Response.json(provider==="anthropic"?{content:[{type:"text",text:JSON.stringify(result)}]}:{choices:[{message:{content:JSON.stringify(result)}}]}));vi.stubGlobal("fetch",fetcher);
 expect(await extractKnowledge("fixture")).toEqual(result);const [url,options]=fetcher.mock.calls[0];expect(String(url)).toBe(provider==="anthropic"?"https://api.anthropic.com/v1/messages":provider==="openai"?"https://api.openai.com/v1/chat/completions":"https://compatible.example/v1/chat/completions");
 expect(options.redirect).toBe("error");expect(JSON.parse(options.body).model).toBe("test-model");expect(provider==="anthropic"?options.headers["x-api-key"]:options.headers.authorization).toContain("test-only-secret");
});
it("does not infer another provider or silently fall back on missing configuration",()=>{vi.stubEnv("LLM_PROVIDER","unknown");expect(llmConfig).toThrow();vi.stubEnv("LLM_PROVIDER","anthropic");vi.stubEnv("LLM_API_KEY","");vi.stubEnv("GEMINI_API_KEY","another-key");expect(llmConfig).toThrow();});
it("rejects insecure endpoints and invalid knowledge without exposing provider response bodies",async()=>{
 vi.stubEnv("LLM_PROVIDER","openai-compatible");vi.stubEnv("LLM_BASE_URL","http://outside.example/v1/");expect(llmConfig).toThrow();vi.stubEnv("LLM_BASE_URL","https://compatible.example/v1/");
 vi.stubGlobal("fetch",vi.fn().mockResolvedValue(Response.json({choices:[{message:{content:'not-json-secret'}}]})));await expect(extractKnowledge("fixture")).rejects.toThrow("invalid knowledge JSON");
 vi.stubGlobal("fetch",vi.fn().mockResolvedValue(new Response('provider-secret',{status:401})));await expect(extractKnowledge("fixture")).rejects.toThrow("HTTP 401");
});
it("uses the native Gemini adapter when selected",async()=>{vi.stubEnv("LLM_PROVIDER","gemini");native.mockResolvedValue(result);expect(await extractKnowledge("fixture","note")).toEqual(result);expect(native).toHaveBeenCalledWith("fixture","note");});

it("rejects incomplete Claude output even when its text is valid JSON",async()=>{vi.stubEnv("LLM_PROVIDER","anthropic");vi.stubGlobal("fetch",vi.fn().mockResolvedValue(Response.json({stop_reason:"max_tokens",content:[{type:"text",text:JSON.stringify(result)}]})));await expect(extractKnowledge("fixture")).rejects.toThrow("incomplete or refused");});
