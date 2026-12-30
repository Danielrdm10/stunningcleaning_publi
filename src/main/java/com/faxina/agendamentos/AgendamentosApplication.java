package com.faxina.agendamentos;

import java.time.ZoneId;
import java.util.TimeZone;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class AgendamentosApplication {

    /** The business runs in Florida; hosting containers default to UTC. */
    private static final String FUSO_PADRAO = "America/New_York";

    public static void main(String[] args) {
        // Set before the context starts so every "now" -- the employee's three-day window,
        // analytics months, report periods, @Future validation -- is local business time.
        // ZoneId.of rejects a bad id loudly instead of silently falling back to UTC.
        String zona = System.getenv().getOrDefault("APP_TIMEZONE", FUSO_PADRAO);
        TimeZone.setDefault(TimeZone.getTimeZone(ZoneId.of(zona)));

        SpringApplication.run(AgendamentosApplication.class, args);
    }
}
