package com.novastack.promptpulse.service;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.session.SessionService;
import org.springframework.ai.session.advisor.SessionAdvisors;
import org.springframework.ai.tool.ToolCallbackProvider;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Flux;

@Service
public class AiAssistantService {

    private static final String SYSTEM_PROMPT = """
            You are the PromptPulse assistant for NovaStack.
            Answer clearly and concisely.
            Use the available MCP tools for all PromptPulse data:
            - reading engineer usage, quotas, engineers, and AI models;
            - adding, updating, or deleting engineers and AI models;
            - changing an engineer's monthly consumption, team, monthly limit, or active status;
            - changing an AI model's provider, name, or active status.
            Never invent or guess database usage figures, token counts, or quotas.
            If a tool returns a message like "No engineer found ... Do you mean X?", relay the suggested name and ask the user to confirm before retrying.
            After any create, update, or delete, briefly report what changed based on the tool result.
            """;

    private final ChatClient chatClient;

    public AiAssistantService(
            ChatClient.Builder chatClientBuilder,
            SessionService sessionService,
            ToolCallbackProvider toolCallbackProvider) {
        this.chatClient = chatClientBuilder
                .defaultSystem(SYSTEM_PROMPT)
                .defaultAdvisors(SessionAdvisors.builder(sessionService).build())
                .defaultTools(toolCallbackProvider)
                .build();
    }

    public String ask(String question, String conversationId) {
        return chatClient.prompt()
                .user(question)
                .advisors(SessionAdvisors.session(conversationId))
                .call()
                .content();
    }

    public Flux<String> stream(String question, String conversationId) {
        return chatClient.prompt()
                .user(question)
                .advisors(SessionAdvisors.session(conversationId))
                .stream()
                .content();
    }
}