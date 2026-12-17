package com.fitness;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.fitness.entity.ActionEntity;
import com.fitness.entity.PlanDetailEntity;
import com.fitness.entity.PlanEntity;
import com.fitness.entity.RecordEntity;
import com.fitness.entity.UserEntity;
import com.fitness.mapper.ActionMapper;
import com.fitness.mapper.PlanDetailMapper;
import com.fitness.mapper.PlanMapper;
import com.fitness.mapper.RecordMapper;
import com.fitness.mapper.UserMapper;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;

class SchemaDefinitionTest {
    private static final Map<Class<?>, String> ENTITY_TABLES = Map.of(
            UserEntity.class, "user",
            ActionEntity.class, "action",
            PlanEntity.class, "plan",
            PlanDetailEntity.class, "plan_detail",
            RecordEntity.class, "record");

    @Test
    void entitiesMapToAllRequiredTables() {
        ENTITY_TABLES.forEach((entityClass, tableName) ->
                assertEquals(tableName, entityClass.getAnnotation(TableName.class).value()));
    }

    @Test
    void mapperInterfacesExtendMyBatisPlusBaseMapper() {
        for (Class<?> mapper : new Class<?>[] {
                UserMapper.class, ActionMapper.class, PlanMapper.class, PlanDetailMapper.class, RecordMapper.class}) {
            assertTrue(BaseMapper.class.isAssignableFrom(mapper), mapper.getSimpleName() + " should extend BaseMapper");
        }
    }

    @Test
    void lombokGeneratesEntityAccessors() throws ReflectiveOperationException {
        assertNotNull(UserEntity.class.getMethod("getId"));
        assertNotNull(UserEntity.class.getMethod("setUsername", String.class));
    }

    @Test
    void schemaCreatesAllTablesAsUtf8mb4InnoDb() throws IOException {
        String schema = Files.readString(Path.of("src/main/resources/schema.sql"), StandardCharsets.UTF_8);
        for (String tableName : ENTITY_TABLES.values()) {
            assertTrue(Pattern.compile("CREATE TABLE IF NOT EXISTS `" + tableName + "`", Pattern.CASE_INSENSITIVE)
                    .matcher(schema).find(), "schema should create table " + tableName);
        }
        assertEquals(5, Pattern.compile("CREATE TABLE IF NOT EXISTS", Pattern.CASE_INSENSITIVE)
                .matcher(schema).results().count());
        assertEquals(5, Pattern.compile("ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
                Pattern.CASE_INSENSITIVE).matcher(schema).results().count());
    }
}
