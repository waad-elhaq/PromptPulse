package com.novastack.promptpulse.repository;

import com.novastack.promptpulse.model.Engineer;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface EngineerRepository extends JpaRepository<Engineer, Long> {
    Optional<Engineer> findByFullNameIgnoreCase(String fullName);
}