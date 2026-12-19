package com.novastack.promptpulse.service;

import com.novastack.promptpulse.dto.ModelResponse;
import com.novastack.promptpulse.repository.LlmModelRepository;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class ModelService {

    private final LlmModelRepository llmModelRepository;

    public ModelService(LlmModelRepository llmModelRepository) {
        this.llmModelRepository = llmModelRepository;
    }

    public List<ModelResponse> getAllModels() {
        return llmModelRepository.findAll().stream()
                .map(m -> new ModelResponse(
                        m.getId(),
                        m.getProvider(),
                        m.getModelName(),
                        m.isActive()
                ))
                .toList();
    }
}