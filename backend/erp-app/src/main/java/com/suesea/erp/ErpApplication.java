package com.suesea.erp;

import com.suesea.erp.config.ProfileFieldPolicyProperties;
import com.suesea.erp.config.ProfileModerationProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;

/**
 * Main Spring Boot entry point for the Erp backend application.
 */
@SpringBootApplication
@EnableConfigurationProperties({
        ProfileModerationProperties.class,
        ProfileFieldPolicyProperties.class
})
public class ErpApplication {
    public static void main(String[] args) {
        SpringApplication.run(ErpApplication.class, args);
    }
}
