package com.novastack.promptpulse.mcpserver.tools;

import com.novastack.promptpulse.mcpserver.model.Engineer;
import com.novastack.promptpulse.mcpserver.repository.EngineerRepository;
import com.novastack.promptpulse.mcpserver.repository.UsageLogRepository;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Component
public class MonthlyUsageTools {

    private final EngineerRepository engineerRepository;
    private final UsageLogRepository usageLogRepository;

    public MonthlyUsageTools(EngineerRepository engineerRepository, UsageLogRepository usageLogRepository) {
        this.engineerRepository = engineerRepository;
        this.usageLogRepository = usageLogRepository;
    }

    @McpTool(description = "Get the current calendar month's token usage, monthly quota, remaining tokens, and quota status for an engineer by full name. If the name is not exact, returns a \"Do you mean ...?\" suggestion.")
    public String getMonthlyUsage(
            @McpToolParam(description = "Full name of the engineer, e.g. Nour Ben Salem", required = true) String fullName) {

        if (fullName == null || fullName.isBlank()) {
            return "Engineer full name is required.";
        }

        String input = fullName.trim();
        Engineer engineer = engineerRepository.findByFullNameIgnoreCase(input)
                .orElse(null);

        if (engineer == null) {
            return engineerNotFoundMessage(input);
        }

        LocalDate firstDayOfMonth = LocalDate.now().withDayOfMonth(1);
        LocalDateTime startOfMonth = firstDayOfMonth.atStartOfDay();
        LocalDateTime startOfNextMonth = firstDayOfMonth.plusMonths(1).atStartOfDay();

        long consumed = usageLogRepository.sumMonthlyTokensByEngineerId(
                engineer.getId(), startOfMonth, startOfNextMonth);
        long quota = engineer.getMonthlyTokenLimit() != null ? engineer.getMonthlyTokenLimit() : 0L;
        long remaining = Math.max(0L, quota - consumed);
        double pct = quota > 0 ? (consumed * 100.0) / quota : 0.0;

        String status;
        if (quota > 0 && consumed >= quota) {
            status = "Quota reached";
        } else if (pct >= 80.0) {
            status = "Near limit";
        } else {
            status = "Normal";
        }

        return String.format(
                "Engineer: %s | Team: %s | Month: %s | Consumed tokens: %d | Monthly quota: %d | Remaining tokens: %d | Usage: %.1f%% | Status: %s",
                engineer.getFullName(),
                engineer.getTeam(),
                firstDayOfMonth.getMonth(),
                consumed,
                quota,
                remaining,
                pct,
                status
        );
    }

    @McpTool(description = "Lists all active engineers whose token usage this month is at or above 80% of their monthly quota.")
    public String listEngineersNearQuota() {
        LocalDate firstDayOfMonth = LocalDate.now().withDayOfMonth(1);
        LocalDateTime startOfMonth = firstDayOfMonth.atStartOfDay();
        LocalDateTime startOfNextMonth = firstDayOfMonth.plusMonths(1).atStartOfDay();

        var results = engineerRepository.findAll().stream()
                .filter(Engineer::isActive)
                .map(e -> {
                    long consumed = usageLogRepository.sumMonthlyTokensByEngineerId(
                            e.getId(), startOfMonth, startOfNextMonth);
                    long quota = e.getMonthlyTokenLimit() != null ? e.getMonthlyTokenLimit() : 0L;
                    double pct = quota > 0 ? (consumed * 100.0) / quota : 0.0;
                    return new Object[]{e.getFullName(), consumed, quota, pct};
                })
                .filter(row -> (double) row[3] >= 80.0)
                .map(row -> String.format("- %s: %d / %d tokens (%.1f%%)",
                        row[0], row[1], row[2], row[3]))
                .toList();

        return results.isEmpty()
                ? "No active engineers are currently at or above 80% of their monthly quota."
                : "Engineers at or above 80% quota this month:\n" + String.join("\n", results);
    }

    private String engineerNotFoundMessage(String input) {
        List<String> names = engineerRepository.findAllByOrderByIdAsc().stream()
                .map(Engineer::getFullName)
                .toList();
        if (names.isEmpty()) {
            return "No engineer found with full name: " + input + ". No engineers are registered yet.";
        }
        String suggestion = NameSuggestion.suggest(input, names);
        if (suggestion != null) {
            return "No engineer found with full name: " + input + ". Do you mean " + suggestion + "?";
        }
        return "No engineer found with full name: " + input + ". Available engineers: " + String.join(", ", names);
    }
}
