package com.mlb.portfolio.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import java.util.Map;

public record HomepageContent(
    @NotNull @Size(max=16) Map<@Pattern(regexp="availability|intro|portraitUrl|portraitAlt|photoNote|flipNote|learning|learningPhotoUrl|learningPhotoAlt|resumeUrl|contactIntro|overviewJson|backendJson|nowJson") String, @NotBlank @Size(max=4000) String> fields,
    @NotNull @Size(max=12) List<@NotNull @Valid Entry> skills,
    @NotNull @Size(max=12) List<@NotNull @Valid Entry> stack
) {
    public record Entry(@NotBlank @Size(max=80) String label, @NotBlank @Size(max=600) String description) {}
    public static HomepageContent defaults() {
        return new HomepageContent(Map.of(), List.of(), List.of());
    }
}
