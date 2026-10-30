package com.fixedsource.db;

import com.fixedsource.service.RuleCatalogService;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

@Component
public class DataInitializer implements CommandLineRunner {

    private final SchemaService schemaService;
    private final SeedService seedService;
    private final RuleCatalogService ruleCatalogService;

    public DataInitializer(SchemaService schemaService, SeedService seedService,
                           RuleCatalogService ruleCatalogService) {
        this.schemaService = schemaService;
        this.seedService = seedService;
        this.ruleCatalogService = ruleCatalogService;
    }

    @Override
    public void run(String... args) {
        schemaService.initialize();
        ruleCatalogService.ensureCatalog();
        seedService.seedIfNeeded();
        seedService.ensureSupplementalData();
        ruleCatalogService.backfillIfNeeded();
    }
}
