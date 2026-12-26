package com.zentalk.chat.entity;

import jakarta.persistence.*;
import lombok.Getter;

@Entity
@Getter
@Table(name = "states")
public class State {
    @Id
    private Long id;
    private String name;
}
