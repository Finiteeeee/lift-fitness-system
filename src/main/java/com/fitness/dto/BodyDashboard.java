package com.fitness.dto;
import com.fitness.entity.BodyMeasurement;
import java.util.List;
public record BodyDashboard(BodyMeasurement latest, List<BodyMeasurement> records, int days) {}
