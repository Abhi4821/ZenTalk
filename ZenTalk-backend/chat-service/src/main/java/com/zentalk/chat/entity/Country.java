package com.zentalk.chat.entity;

import jakarta.persistence.*;
import lombok.Getter;

@Entity
@Getter
@Table(name = "countries")
public class Country {
    @Id
    private Long id;
    private String name;
}
