package com.fitness.common;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import org.junit.jupiter.api.Test;

class ResultTest {
    @Test
    void successWithoutDataUsesSuccessCodeAndMessage() {
        Result<Void> result = Result.success();
        assertEquals(200, result.getCode());
        assertEquals("success", result.getMsg());
        assertNull(result.getData());
    }

    @Test
    void successWithDataKeepsPayload() {
        Result<String> result = Result.success("ok");
        assertEquals(200, result.getCode());
        assertEquals("ok", result.getData());
    }

    @Test
    void errorKeepsMessageAndErrorCode() {
        Result<Void> result = Result.error(401, "unauthorized");
        assertEquals(401, result.getCode());
        assertEquals("unauthorized", result.getMsg());
        assertNull(result.getData());
    }
}
