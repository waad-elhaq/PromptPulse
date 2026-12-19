package com.novastack.promptpulse.dto;

public record QuotaResponse(
        Long engineerId,
        String engineerName,
        long consumedTokens,
        long monthlyTokenLimit,
        long remainingQuota,
        double usagePercentage,
        String status
) {}