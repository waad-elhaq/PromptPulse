package com.novastack.promptpulse.mcpserver.tools;

import com.novastack.promptpulse.mcpserver.model.Engineer;
import com.novastack.promptpulse.mcpserver.model.LlmModel;
import com.novastack.promptpulse.mcpserver.model.UsageLog;
import com.novastack.promptpulse.mcpserver.repository.EngineerRepository;
import com.novastack.promptpulse.mcpserver.repository.LlmModelRepository;
import com.novastack.promptpulse.mcpserver.repository.UsageLogRepository;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Component
public class ManagementTools {

    private final EngineerRepository engineerRepository;
    private final LlmModelRepository llmModelRepository;
    private final UsageLogRepository usageLogRepository;

    public ManagementTools(
            EngineerRepository engineerRepository,
            LlmModelRepository llmModelRepository,
            UsageLogRepository usageLogRepository) {
        this.engineerRepository = engineerRepository;
        this.llmModelRepository = llmModelRepository;
        this.usageLogRepository = usageLogRepository;
    }

    /* ---------- Engineer tools ---------- */

    @McpTool(description = "List all engineers with their id, full name, team, monthly token limit, active status, and current month's consumed tokens.")
    public String listEngineers() {
        List<Engineer> engineers = engineerRepository.findAllByOrderByIdAsc();
        if (engineers.isEmpty()) {
            return "No engineers are registered yet.";
        }

        LocalDate firstDayOfMonth = LocalDate.now().withDayOfMonth(1);
        LocalDateTime startOfMonth = firstDayOfMonth.atStartOfDay();
        LocalDateTime startOfNextMonth = firstDayOfMonth.plusMonths(1).atStartOfDay();

        StringBuilder result = new StringBuilder("Engineers:\n");
        for (Engineer engineer : engineers) {
            long consumed = usageLogRepository.sumMonthlyTokensByEngineerId(
                    engineer.getId(), startOfMonth, startOfNextMonth);
            result.append(String.format(
                    "- [id=%d] %s | Team: %s | Monthly limit: %d | Consumed this month: %d | Active: %s%n",
                    engineer.getId(),
                    engineer.getFullName(),
                    engineer.getTeam(),
                    engineer.getMonthlyTokenLimit(),
                    consumed,
                    engineer.isActive()));
        }
        return result.toString().trim();
    }

    @McpTool(description = "Add a new engineer to PromptPulse with full name, team, monthly token limit, and active status (default true).")
    @Transactional
    public String addEngineer(
            @McpToolParam(description = "Full name of the engineer, e.g. Nour Ben Salem", required = true) String fullName,
            @McpToolParam(description = "Team of the engineer, e.g. Payment", required = true) String team,
            @McpToolParam(description = "Monthly token limit for the engineer", required = true) Long monthlyTokenLimit,
            @McpToolParam(description = "Whether the engineer is active; defaults to true", required = false) Boolean active) {

        if (fullName == null || fullName.isBlank()) {
            return "Engineer full name is required.";
        }
        if (team == null || team.isBlank()) {
            return "Engineer team is required.";
        }
        if (monthlyTokenLimit == null || monthlyTokenLimit < 0) {
            return "Monthly token limit must be a non-negative number.";
        }

        String name = fullName.trim();
        if (engineerRepository.findByFullNameIgnoreCase(name).isPresent()) {
            return "An engineer named " + name + " already exists.";
        }

        Engineer engineer = new Engineer(
                name,
                team.trim(),
                monthlyTokenLimit,
                active == null || active);
        Engineer saved = engineerRepository.save(engineer);
        return String.format(
                "Engineer added: %s (id=%d, team=%s, monthly limit=%d, active=%s).",
                saved.getFullName(),
                saved.getId(),
                saved.getTeam(),
                saved.getMonthlyTokenLimit(),
                saved.isActive());
    }

    @McpTool(description = "Update an existing engineer's fields: team, monthly token limit, active status, or full name. Use the exact full name; if it is misspelled the tool returns a \"Do you mean ...?\" suggestion.")
    @Transactional
    public String updateEngineer(
            @McpToolParam(description = "Current full name of the engineer", required = true) String fullName,
            @McpToolParam(description = "New team, if changing", required = false) String team,
            @McpToolParam(description = "New monthly token limit, if changing", required = false) Long monthlyTokenLimit,
            @McpToolParam(description = "New active status, if changing", required = false) Boolean active,
            @McpToolParam(description = "New full name, if renaming", required = false) String newFullName) {

        if (fullName == null || fullName.isBlank()) {
            return "Engineer full name is required.";
        }
        String input = fullName.trim();
        Engineer engineer = engineerRepository.findByFullNameIgnoreCase(input).orElse(null);
        if (engineer == null) {
            return engineerNotFoundMessage(input);
        }

        if (monthlyTokenLimit != null && monthlyTokenLimit < 0) {
            return "Monthly token limit must be a non-negative number.";
        }

        boolean changed = false;

        if (newFullName != null && !newFullName.isBlank()) {
            String renamed = newFullName.trim();
            if (!renamed.equalsIgnoreCase(engineer.getFullName())) {
                Engineer existing = engineerRepository.findByFullNameIgnoreCase(renamed).orElse(null);
                if (existing != null && !existing.getId().equals(engineer.getId())) {
                    return "Another engineer named " + renamed + " already exists.";
                }
                engineer.setFullName(renamed);
                changed = true;
            }
        }
        if (team != null && !team.isBlank()) {
            engineer.setTeam(team.trim());
            changed = true;
        }
        if (monthlyTokenLimit != null) {
            engineer.setMonthlyTokenLimit(monthlyTokenLimit);
            changed = true;
        }
        if (active != null) {
            engineer.setActive(active);
            changed = true;
        }

        if (!changed) {
            return "No changes were provided for " + engineer.getFullName() + ".";
        }

        Engineer saved = engineerRepository.save(engineer);
        return String.format(
                "Engineer updated: %s (id=%d, team=%s, monthly limit=%d, active=%s).",
                saved.getFullName(),
                saved.getId(),
                saved.getTeam(),
                saved.getMonthlyTokenLimit(),
                saved.isActive());
    }

    @McpTool(description = "Delete an engineer by exact full name, including their usage logs and model links. If the name is not exact, returns a \"Do you mean ...?\" suggestion and deletes nothing.")
    @Transactional
    public String deleteEngineer(
            @McpToolParam(description = "Full name of the engineer to delete", required = true) String fullName) {

        if (fullName == null || fullName.isBlank()) {
            return "Engineer full name is required.";
        }
        String input = fullName.trim();
        Engineer engineer = engineerRepository.findByFullNameIgnoreCase(input).orElse(null);
        if (engineer == null) {
            return engineerNotFoundMessage(input);
        }

        Long id = engineer.getId();
        String name = engineer.getFullName();
        int removedLogs = usageLogRepository.deleteByEngineerId(id);
        engineerRepository.deleteModelLinksByEngineerId(id);
        engineerRepository.deleteById(id);
        return "Engineer deleted: " + name + " (removed " + removedLogs + " usage log(s)).";
    }

    @McpTool(description = "Set the total tokens consumed by an engineer in the current calendar month to an exact value by adjusting or creating usage logs. Use the exact engineer full name; if misspelled it returns a \"Do you mean ...?\" suggestion.")
    @Transactional
    public String setEngineerMonthlyConsumption(
            @McpToolParam(description = "Full name of the engineer", required = true) String fullName,
            @McpToolParam(description = "Target total tokens consumed this month (non-negative)", required = true) Long consumedTokens) {

        if (fullName == null || fullName.isBlank()) {
            return "Engineer full name is required.";
        }
        if (consumedTokens == null || consumedTokens < 0) {
            return "Consumed tokens must be a non-negative number.";
        }

        String input = fullName.trim();
        Engineer engineer = engineerRepository.findByFullNameIgnoreCase(input).orElse(null);
        if (engineer == null) {
            return engineerNotFoundMessage(input);
        }

        LocalDate firstDayOfMonth = LocalDate.now().withDayOfMonth(1);
        LocalDateTime startOfMonth = firstDayOfMonth.atStartOfDay();
        LocalDateTime startOfNextMonth = firstDayOfMonth.plusMonths(1).atStartOfDay();

        long current = usageLogRepository.sumMonthlyTokensByEngineerId(
                engineer.getId(), startOfMonth, startOfNextMonth);
        long target = consumedTokens;

        if (current == target) {
            return engineer.getFullName() + " already has " + target + " consumed tokens this month.";
        }

        if (target > current) {
            LlmModel model = llmModelRepository.findFirstByActiveTrueOrderByIdAsc()
                    .or(() -> llmModelRepository.findFirstByOrderByIdAsc())
                    .orElse(null);
            if (model == null) {
                return "Cannot increase consumption because no AI model exists. Add an AI model first.";
            }
            long delta = target - current;
            if (delta > Integer.MAX_VALUE) {
                return "Consumption adjustment is too large.";
            }
            usageLogRepository.save(new UsageLog(
                    engineer,
                    model,
                    (int) delta,
                    0,
                    "Manual consumption adjustment",
                    LocalDateTime.now()));
        } else {
            long excess = current - target;
            List<UsageLog> logs = usageLogRepository.findMonthlyByEngineerId(
                    engineer.getId(), startOfMonth, startOfNextMonth);
            for (UsageLog log : logs) {
                if (excess <= 0) {
                    break;
                }
                int in = log.getInputTokens() != null ? log.getInputTokens() : 0;
                int out = log.getOutputTokens() != null ? log.getOutputTokens() : 0;
                long total = (long) in + out;
                if (total <= excess) {
                    usageLogRepository.delete(log);
                    excess -= total;
                } else {
                    long toRemove = excess;
                    int removeOut = (int) Math.min(out, toRemove);
                    out -= removeOut;
                    toRemove -= removeOut;
                    int removeIn = (int) Math.min(in, toRemove);
                    in -= removeIn;
                    toRemove -= removeIn;
                    log.setInputTokens(in);
                    log.setOutputTokens(out);
                    usageLogRepository.save(log);
                    excess = toRemove;
                }
            }
            usageLogRepository.flush();
        }

        long quota = engineer.getMonthlyTokenLimit() != null ? engineer.getMonthlyTokenLimit() : 0L;
        long remaining = Math.max(0L, quota - target);
        double pct = quota > 0 ? (target * 100.0) / quota : 0.0;
        return String.format(
                "Monthly consumption for %s set to %d tokens (was %d). Monthly limit: %d | Remaining: %d | Usage: %.1f%%.",
                engineer.getFullName(),
                target,
                current,
                quota,
                remaining,
                pct);
    }

    /* ---------- AI model tools ---------- */

    @McpTool(description = "List all AI models with their id, provider, model name, and active status.")
    public String listModels() {
        List<LlmModel> models = llmModelRepository.findAllByOrderByIdAsc();
        if (models.isEmpty()) {
            return "No AI models are registered yet.";
        }
        StringBuilder result = new StringBuilder("AI models:\n");
        for (LlmModel model : models) {
            result.append(String.format(
                    "- [id=%d] %s | Provider: %s | Active: %s%n",
                    model.getId(),
                    model.getModelName(),
                    model.getProvider(),
                    model.isActive()));
        }
        return result.toString().trim();
    }

    @McpTool(description = "Add a new AI model to PromptPulse with provider, model name, and active status (default true).")
    @Transactional
    public String addModel(
            @McpToolParam(description = "Provider of the model, e.g. OpenAI", required = true) String provider,
            @McpToolParam(description = "Model name, e.g. GPT-4o", required = true) String modelName,
            @McpToolParam(description = "Whether the model is active; defaults to true", required = false) Boolean active) {

        if (provider == null || provider.isBlank()) {
            return "Model provider is required.";
        }
        if (modelName == null || modelName.isBlank()) {
            return "Model name is required.";
        }

        String providerValue = provider.trim();
        String modelValue = modelName.trim();
        if (llmModelRepository.findFirstByProviderIgnoreCaseAndModelNameIgnoreCase(providerValue, modelValue).isPresent()) {
            return "An AI model named " + modelValue + " from " + providerValue + " already exists.";
        }

        LlmModel model = new LlmModel(providerValue, modelValue, active == null || active);
        LlmModel saved = llmModelRepository.save(model);
        return String.format(
                "AI model added: %s from %s (id=%d, active=%s).",
                saved.getModelName(),
                saved.getProvider(),
                saved.getId(),
                saved.isActive());
    }

    @McpTool(description = "Update an existing AI model's provider, model name, or active status. Identify the model by its current model name; if misspelled the tool returns a \"Do you mean ...?\" suggestion.")
    @Transactional
    public String updateModel(
            @McpToolParam(description = "Current model name of the model to update, e.g. GPT-4o", required = true) String modelName,
            @McpToolParam(description = "New provider, if changing", required = false) String newProvider,
            @McpToolParam(description = "New model name, if renaming", required = false) String newModelName,
            @McpToolParam(description = "New active status, if changing", required = false) Boolean active) {

        if (modelName == null || modelName.isBlank()) {
            return "Model name is required.";
        }
        String input = modelName.trim();
        LlmModel model = llmModelRepository.findFirstByModelNameIgnoreCase(input).orElse(null);
        if (model == null) {
            return modelNotFoundMessage(input);
        }

        boolean changed = false;

        if (newModelName != null && !newModelName.isBlank()) {
            String renamed = newModelName.trim();
            if (!renamed.equalsIgnoreCase(model.getModelName())) {
                String targetProvider = newProvider != null && !newProvider.isBlank()
                        ? newProvider.trim()
                        : model.getProvider();
                LlmModel existing = llmModelRepository
                        .findFirstByProviderIgnoreCaseAndModelNameIgnoreCase(targetProvider, renamed)
                        .orElse(null);
                if (existing != null && !existing.getId().equals(model.getId())) {
                    return "An AI model named " + renamed + " from " + targetProvider + " already exists.";
                }
                model.setModelName(renamed);
                changed = true;
            }
        }
        if (newProvider != null && !newProvider.isBlank()) {
            model.setProvider(newProvider.trim());
            changed = true;
        }
        if (active != null) {
            model.setActive(active);
            changed = true;
        }

        if (!changed) {
            return "No changes were provided for " + model.getModelName() + ".";
        }

        LlmModel saved = llmModelRepository.save(model);
        return String.format(
                "AI model updated: %s from %s (id=%d, active=%s).",
                saved.getModelName(),
                saved.getProvider(),
                saved.getId(),
                saved.isActive());
    }

    @McpTool(description = "Delete an AI model by model name, including its usage logs and engineer links. If the name is not exact, returns a \"Do you mean ...?\" suggestion and deletes nothing.")
    @Transactional
    public String deleteModel(
            @McpToolParam(description = "Model name of the AI model to delete", required = true) String modelName) {

        if (modelName == null || modelName.isBlank()) {
            return "Model name is required.";
        }
        String input = modelName.trim();
        LlmModel model = llmModelRepository.findFirstByModelNameIgnoreCase(input).orElse(null);
        if (model == null) {
            return modelNotFoundMessage(input);
        }

        Long id = model.getId();
        String name = model.getModelName();
        String provider = model.getProvider();
        int removedLogs = usageLogRepository.deleteByModelId(id);
        llmModelRepository.deleteEngineerLinksByModelId(id);
        llmModelRepository.deleteById(id);
        return "AI model deleted: " + name + " from " + provider + " (removed " + removedLogs + " usage log(s)).";
    }

    /* ---------- Lookup helpers ---------- */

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

    private String modelNotFoundMessage(String input) {
        List<String> names = llmModelRepository.findAllByOrderByIdAsc().stream()
                .map(LlmModel::getModelName)
                .toList();
        if (names.isEmpty()) {
            return "No AI model found with name: " + input + ". No AI models are registered yet.";
        }
        String suggestion = NameSuggestion.suggest(input, names);
        if (suggestion != null) {
            return "No AI model found with name: " + input + ". Do you mean " + suggestion + "?";
        }
        return "No AI model found with name: " + input + ". Available models: " + String.join(", ", names);
    }
}
