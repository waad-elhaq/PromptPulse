package com.novastack.promptpulse.repository;

import com.novastack.promptpulse.model.LlmModel;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LlmModelRepository extends JpaRepository<LlmModel, Long> {
}