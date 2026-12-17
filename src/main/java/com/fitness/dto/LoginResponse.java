package com.fitness.dto;
public record LoginResponse(String accessToken, String tokenType, long expiresIn, UserProfileResponse user) {}
