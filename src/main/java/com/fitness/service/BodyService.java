package com.fitness.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fitness.common.ConflictException;
import com.fitness.dto.BodyDashboard;
import com.fitness.dto.BodySaveRequest;
import com.fitness.entity.BodyMeasurement;
import com.fitness.mapper.BodyMapper;
import com.fitness.mapper.CoachMemberMapper;
import com.fitness.mapper.UserMapper;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BodyService {
    private final AuthService auth;
    private final BodyMapper rows;
    private final UserMapper users;
    private final CoachMemberMapper bindings;

    public BodyService(AuthService auth, BodyMapper rows, UserMapper users, CoachMemberMapper bindings) {
        this.auth = auth;
        this.rows = rows;
        this.users = users;
        this.bindings = bindings;
    }

    private static LocalDate today() {
        return LocalDate.now(ZoneId.of("Asia/Shanghai"));
    }

    @Transactional(readOnly = true)
    public BodyDashboard mine(int days) {
        return dashboard(auth.currentUserId(), days);
    }

    @Transactional(readOnly = true)
    public BodyDashboard member(Long memberId, int days) {
        var coach = auth.currentUser();
        if (!"COACH".equals(coach.getRole()) || memberId == null
                || bindings.countActiveBinding(coach.getId(), memberId, coach.getGymId()) == 0) {
            throw new AccessDeniedException("会员不属于当前教练");
        }
        return dashboard(memberId, days);
    }

    private BodyDashboard dashboard(Long memberId, int days) {
        if (days != 30 && days != 90 && days != 365) {
            throw new IllegalArgumentException("请选择30、90或365天");
        }
        var latest = rows.selectOne(Wrappers.<BodyMeasurement>query()
                .eq("user_id", memberId).orderByDesc("measured_on").last("LIMIT 1"));
        // 只返回真实测量，缺测日期不补零；最新一条独立于看板的时间窗口。
        var records = rows.selectList(Wrappers.<BodyMeasurement>query()
                .eq("user_id", memberId).ge("measured_on", today().minusDays(days - 1))
                .le("measured_on", today()).orderByAsc("measured_on"));
        return new BodyDashboard(latest, records, days);
    }

    private static void number(BigDecimal value, String label, int min, int max, boolean required) {
        if (value == null) {
            if (required) throw new IllegalArgumentException("请填写" + label);
            return;
        }
        if (value.compareTo(BigDecimal.valueOf(min)) < 0
                || value.compareTo(BigDecimal.valueOf(max)) > 0
                || value.stripTrailingZeros().scale() > 2) {
            throw new IllegalArgumentException(label + "须为" + min + "至" + max + "，最多两位小数");
        }
    }

    @Transactional
    public BodyMeasurement save(BodySaveRequest p) {
        if (p == null || p.measuredOn() == null || p.measuredOn().isAfter(today())
                || p.measuredOn().isBefore(today().minusDays(364))) {
            throw new IllegalArgumentException("请选择近365天内的测量日期，不能选择未来日期");
        }
        if (p.version() == null || p.version() < 0) {
            throw new IllegalArgumentException("缺少记录版本，请重新加载后编辑");
        }
        number(p.weight(), "体重(kg)", 20, 500, true);
        number(p.bodyFat(), "体脂率(%)", 1, 75, false);
        number(p.waist(), "腰围(cm)", 30, 250, false);

        // 会员行锁让同一个人的并发首次记录串行化；日期唯一索引作第二层保护。
        var user = users.selectLockedUser(auth.currentUserId());
        if (!"MEMBER".equals(user.getRole())) {
            throw new AccessDeniedException("仅会员可记录身体数据");
        }
        var row = rows.selectOne(Wrappers.<BodyMeasurement>query()
                .eq("user_id", user.getId()).eq("measured_on", p.measuredOn()));
        if ((row == null ? 0 : row.getVersion()) != p.version()) {
            throw new ConflictException("该日期已有记录或已被修改，请重新加载后编辑");
        }
        boolean create = row == null;
        if (create) {
            row = new BodyMeasurement();
            row.setUserId(user.getId());
            row.setMeasuredOn(p.measuredOn());
        }
        row.setWeight(p.weight());
        row.setBodyFat(p.bodyFat());
        row.setWaist(p.waist());
        row.setVersion(p.version() + 1);
        if (create) {
            rows.insert(row);
        } else {
            // 明确写入 null，使用户能清除选填数据，而不是沿用旧值。
            rows.update(null, Wrappers.<BodyMeasurement>update().eq("id", row.getId())
                    .set("weight", p.weight()).set("body_fat", p.bodyFat())
                    .set("waist", p.waist()).set("version", row.getVersion()));
        }
        // 测量独立于档案：不把默认体重冒充真实测量，也不覆盖历史档案。
        return row;
    }
}
