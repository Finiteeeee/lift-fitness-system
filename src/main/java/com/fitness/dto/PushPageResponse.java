package com.fitness.dto;
import java.util.List;
public record PushPageResponse(List<PushResponse> items, long total, long unreadCount, int page, int pageSize) {}
