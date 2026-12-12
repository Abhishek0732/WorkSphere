package com.worksphere;

import jakarta.annotation.PostConstruct;
import java.util.TimeZone;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@ConfigurationPropertiesScan
@EnableScheduling
public class WorkSphereApplication {

    public static void main(String[] args) {
        SpringApplication.run(WorkSphereApplication.class, args);
    }

    @PostConstruct
    void initUtcTimezone() {
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
    }
}
