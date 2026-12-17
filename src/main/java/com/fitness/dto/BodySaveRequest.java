package com.fitness.dto;
import java.math.BigDecimal;
import java.time.LocalDate;
public record BodySaveRequest(LocalDate measuredOn, BigDecimal weight, BigDecimal bodyFat, BigDecimal waist, Integer version) {}
