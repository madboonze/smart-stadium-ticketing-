package com.smartstadium;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * Scheduling is on because {@code BookingService} releases abandoned seat holds on a
 * timer. Without it, a checkout nobody finished would keep its seats forever.
 */
@EnableScheduling
@SpringBootApplication
public class SmartStadiumApplication {
    public static void main(String[] args) {
        SpringApplication.run(SmartStadiumApplication.class, args);
    }
}
