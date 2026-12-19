package com.novastack.promptpulse.dto;

import java.time.LocalDateTime;

public record UsageResponse(
        Long id,
        Long engineerId,
        String engineerName,
        Long modelId,
        String modelName,
        Integer inputTokens,
        Integer outputTokens,
        Integer totalTokens,
        String purpose,
        LocalDateTime usedAt
) {}