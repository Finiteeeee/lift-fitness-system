package com.fitness.dto;
import java.time.LocalDate;
public record DailyActivityResponse(LocalDate date,long members) {}
