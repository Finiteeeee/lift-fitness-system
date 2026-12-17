package com.fitness.service;

import com.fitness.entity.UserEntity;

public interface UserService {
    UserEntity loginOrRegister(String username, String password);
    UserEntity loginExisting(String username, String password);
}
