package com.novastack.promptpulse.dto;

public record UsageRequest(
        Long engineerId,
        Long modelId,
        Integer inputTokens,
        Integer outputTokens,
        String purpose
) {}