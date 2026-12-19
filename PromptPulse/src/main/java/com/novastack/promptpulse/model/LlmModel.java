package com.novastack.promptpulse.model;

import jakarta.persistence.*;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Entity
@Table(name = "llm_models")
public class LlmModel {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String provider;

    @Column(name = "model_name", nullable = false)
    private String modelName;

    @Column(nullable = false)
    private boolean active = true;

    @ManyToMany(mappedBy = "allowedModels")
    private Set<Engineer> engineers = new HashSet<>();

    @OneToMany(mappedBy = "model")
    private List<UsageLog> usageLogs = new ArrayList<>();

    public LlmModel() {
    }

    public LlmModel(String provider, String modelName, boolean active) {
        this.provider = provider;
        this.modelName = modelName;
        this.active = active;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getProvider() { return provider; }
    public void setProvider(String provider) { this.provider = provider; }

    public String getModelName() { return modelName; }
    public void setModelName(String modelName) { this.modelName = modelName; }

    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }

    public Set<Engineer> getEngineers() { return engineers; }
    public void setEngineers(Set<Engineer> engineers) { this.engineers = engineers; }

    public List<UsageLog> getUsageLogs() { return usageLogs; }
    public void setUsageLogs(List<UsageLog> usageLogs) { this.usageLogs = usageLogs; }
}