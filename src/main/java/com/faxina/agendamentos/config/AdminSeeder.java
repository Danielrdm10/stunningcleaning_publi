package com.faxina.agendamentos.config;

import com.faxina.agendamentos.domain.Perfil;
import com.faxina.agendamentos.domain.Usuario;
import com.faxina.agendamentos.repository.UsuarioRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;

@Configuration
public class AdminSeeder {

    @Bean
    CommandLineRunner criarAdminInicial(
            UsuarioRepository usuarioRepository,
            PasswordEncoder passwordEncoder,
            @Value("${app.admin.name}") String nome,
            @Value("${app.admin.email}") String email,
            @Value("${app.admin.password}") String senha
    ) {
        return args -> {
            var existente = usuarioRepository.findByEmail(email);
            if (existente.isPresent()) {
                Usuario admin = existente.get();
                admin.setNome(nome);
                admin.setSenha(passwordEncoder.encode(senha));
                admin.setPerfil(Perfil.ADMIN);
                admin.setAtivo(true);
                usuarioRepository.save(admin);
                return;
            }
            Usuario admin = new Usuario();
            admin.setNome(nome);
            admin.setEmail(email);
            admin.setSenha(passwordEncoder.encode(senha));
            admin.setPerfil(Perfil.ADMIN);
            admin.setAtivo(true);
            usuarioRepository.save(admin);
        };
    }
}
