package com.fitness.service;

import com.fitness.dto.UserProfileResponse;
import com.fitness.entity.UserEntity;
import com.fitness.mapper.UserMapper;
import com.fitness.mapper.CoachMemberMapper;
import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import java.util.List;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.access.AccessDeniedException;

/** Account administration and primary coach assignment, scoped to the admin's gym. */
@Service
public class AdminService {
    private final AuthService auth;
    private final UserMapper users;
    private final CoachMemberMapper bindings;
    public AdminService(AuthService auth, UserMapper users, CoachMemberMapper bindings) {
        this.auth = auth; this.users = users; this.bindings = bindings;
    }
    public List<UserProfileResponse> listUsers() {
        return users.selectList(Wrappers.<UserEntity>lambdaQuery()
                .eq(UserEntity::getGymId, auth.currentUser().getGymId())).stream().map(UserProfileResponse::from).toList();
    }
    public List<com.fitness.dto.BindingResponse> listBindings() { return bindings.selectBindings(auth.currentUser().getGymId()); }
    private UserEntity scopedUser(Long id) {
        var user = users.selectById(id);
        if (user == null || !auth.currentUser().getGymId().equals(user.getGymId())) {
            throw new AccessDeniedException("账号不属于当前机构");
        }
        return user;
    }
    @Transactional
    public void changeRole(Long id, String role) {
        if (!Set.of("ADMIN", "COACH", "MEMBER").contains(role == null ? "" : role)) {
            throw new IllegalArgumentException("无效角色");
        }
        lock(id);
        scopedUser(id);
        if (id.equals(auth.currentUserId())) throw new IllegalArgumentException("不能变更自己的管理员角色");
        if (bindings.countActiveConnections(id) > 0) throw new IllegalArgumentException("请先解除有效教练绑定");
        users.changeRole(id, role);
    }
    @Transactional
    public void changeStatus(Long id, Integer status) {
        if (status == null || (status != 0 && status != 1)) throw new IllegalArgumentException("无效账号状态");
        lock(id); scopedUser(id);
        if (id.equals(auth.currentUserId())) throw new IllegalArgumentException("不能停用自己");
        users.changeStatus(id, status);
    }
    @Transactional
    public void bind(Long coachId, Long memberId) {
        if (coachId == null || memberId == null || coachId.equals(memberId)) throw new IllegalArgumentException("请选择教练和会员");
        // Serialize by member first. Ending a binding rechecks its old coach foreign key.
        lock(memberId);
        var coaches=new java.util.TreeSet<Long>(); coaches.add(coachId);
        Long previous=bindings.selectActiveCoach(memberId); if(previous!=null) coaches.add(previous);
        for(Long id:coaches) lock(id);
        var coach = scopedUser(coachId); var member = scopedUser(memberId);
        if (!"COACH".equals(coach.getRole()) || !"MEMBER".equals(member.getRole())
                || coach.getStatus() != 1 || member.getStatus() != 1) throw new IllegalArgumentException("需选择启用的教练和会员");
        if (bindings.countActiveBinding(coachId, memberId, coach.getGymId()) > 0) return;
        endBinding(memberId);
        bindings.bind(coach.getGymId(), coachId, memberId, auth.currentUserId());
    }
    @Transactional
    public void unbind(Long memberId) {
        lock(memberId);
        Long coach=bindings.selectActiveCoach(memberId); if(coach!=null) lock(coach);
        scopedUser(memberId); endBinding(memberId);
    }
    private void endBinding(Long memberId) {
        bindings.endBindings(memberId);
        bindings.cancelPendingPushes(memberId);
    }
    private void lock(Long id) {
        if (id == null || id <= 0) throw new IllegalArgumentException("无效账号ID");
        users.lockUser(id);
    }
}
