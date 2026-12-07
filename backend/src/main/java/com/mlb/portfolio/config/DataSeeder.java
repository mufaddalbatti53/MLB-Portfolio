package com.mlb.portfolio.config;

import com.mlb.portfolio.model.BootstrapState;
import com.mlb.portfolio.model.Experience;
import com.mlb.portfolio.model.PortfolioProfile;
import com.mlb.portfolio.model.Project;
import com.mlb.portfolio.repository.BootstrapStateRepository;
import com.mlb.portfolio.repository.ExperienceRepository;
import com.mlb.portfolio.repository.PortfolioProfileRepository;
import com.mlb.portfolio.repository.ProjectRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Component;

@Component
@Order(100)
public final class DataSeeder implements ApplicationRunner {
    private static final String BASE_SEED_VERSION = "mlb_initial_profile_projects_v1";
    private static final String CASE_STUDY_SEED_VERSION = "mlb_project_case_studies_v2";
    private static final String PROFILE_IDENTITY_SEED_VERSION = "mlb_profile_identity_v3";
    private static final String PORTFOLIO_COPY_VERSION = "mlb_first_person_copy_v5";
    private static final String EDITORIAL_COPY_VERSION = "mlb_editorial_copy_v6";
    private static final Pattern BCRYPT = Pattern.compile("\\$2[aby]\\$\\d{2}\\$[./A-Za-z0-9]{53}");
    private static final int MIN_SIGNING_KEY_BYTES = 32;

    private final MongoTemplate mongo;
    private final PortfolioProfileRepository profiles;
    private final ProjectRepository projects;
    private final ExperienceRepository experiences;
    private final BootstrapStateRepository states;
    private final boolean enabled;
    private final String adminUsername;
    private final String adminPasswordHash;
    private final String signingKey;
    private final int jwtTtlMinutes;
    private final Clock clock;

    @Autowired
    public DataSeeder(
            MongoTemplate mongo,
            PortfolioProfileRepository profiles,
            ProjectRepository projects,
            ExperienceRepository experiences,
            BootstrapStateRepository states,
            @Value("${mlb.seed.enabled:true}") boolean enabled,
            @Value("${mlb.security.admin-username}") String adminUsername,
            @Value("${mlb.security.admin-password-hash}") String adminPasswordHash,
            @Value("${mlb.security.jwt-secret}") String signingKey,
            @Value("${mlb.security.jwt-ttl-minutes:15}") int jwtTtlMinutes) {
        this(mongo, profiles, projects, experiences, states, enabled, adminUsername, adminPasswordHash,
            signingKey, jwtTtlMinutes, Clock.systemUTC());
    }

    DataSeeder(
            MongoTemplate mongo,
            PortfolioProfileRepository profiles,
            ProjectRepository projects,
            ExperienceRepository experiences,
            BootstrapStateRepository states,
            boolean enabled,
            String adminUsername,
            String adminPasswordHash,
            String signingKey,
            int jwtTtlMinutes,
            Clock clock) {
        this.mongo = mongo;
        this.profiles = profiles;
        this.projects = projects;
        this.experiences = experiences;
        this.states = states;
        this.enabled = enabled;
        this.adminUsername = adminUsername;
        this.adminPasswordHash = adminPasswordHash;
        this.signingKey = signingKey;
        this.jwtTtlMinutes = jwtTtlMinutes;
        this.clock = clock;
    }

    @Override
    public void run(ApplicationArguments args) {
        validateSecurityEnvironment();
        backfillLegacyVersions();
        if (!enabled) return;

        Instant now = clock.instant();
        if (!states.existsById(BASE_SEED_VERSION)) {
            if (!profiles.existsById("owner")) {
                profiles.save(initialProfile(now));
            }
            states.save(new BootstrapState(BASE_SEED_VERSION, now));
        }

        if (!states.existsById(CASE_STUDY_SEED_VERSION)) {
            seedCaseStudies(now);
            states.save(new BootstrapState(CASE_STUDY_SEED_VERSION, now));
        }

        if (!states.existsById(PROFILE_IDENTITY_SEED_VERSION)) {
            migrateKnownLegacyProfileIdentity(now);
            states.save(new BootstrapState(PROFILE_IDENTITY_SEED_VERSION, now));
        }

        if (!states.existsById("portfolio_case_study_corrections_v4")) {
            correctPublishedCaseStudies();
            states.save(new BootstrapState("portfolio_case_study_corrections_v4", now));
        }

        if (!states.existsById(PORTFOLIO_COPY_VERSION)) {
            updatePortfolioCopy(now);
            states.save(new BootstrapState(PORTFOLIO_COPY_VERSION, now));
        }

        if (experiences.count() == 0) {
            experiences.save(initialExperience(now));
        }
        if (!states.existsById(EDITORIAL_COPY_VERSION)) {
            polishPublishedCopy(now);
            states.save(new BootstrapState(EDITORIAL_COPY_VERSION, now));
        }
        if (!states.existsById("student_portfolio_copy_v7")) {
            publishStudentCopy(now);
            states.save(new BootstrapState("student_portfolio_copy_v7", now));
        }
        if (!states.existsById("project_screenshots_v8")) {
            publishProjectScreenshots(now);
            states.save(new BootstrapState("project_screenshots_v8", now));
        }
        if (!states.existsById("compliscan_dashboard_preview_v9")) {
            Query oldLogo = Query.query(Criteria.where("slug").is("complisca-prototype")
                .and("imageUrl").is("https://prototype-complisca.vercel.app/logo-icon.png"));
            updateScreenshot(oldLogo, "compliscan", "CompliScan workload and pendency overview", now);
            states.save(new BootstrapState("compliscan_dashboard_preview_v9", now));
        }
        if (!states.existsById("internship_hosting_v10")) {
            String intro = "I started with AppSheet in my first month, then moved to writing code. ";
            Query internship = Query.query(Criteria.where("company").is("Web Graphics Studio")
                .and("highlights").is(intro + "I used WordPress for hosting."));
            mongo.updateFirst(internship, new Update().set("highlights.$", intro + "I used Hostinger and Render for hosting.")
                .set("updatedAt", now), Experience.class);
            states.save(new BootstrapState("internship_hosting_v10", now));
        }
        if (!states.existsById("internship_hosting_v11")) {
            String intro = "I started with AppSheet in my first month, then moved to writing code. ";
            Query internship = Query.query(Criteria.where("company").is("Web Graphics Studio")
                .and("highlights").is(intro + "I used Hostinger and Render for hosting."));
            mongo.updateFirst(internship, new Update().set("highlights.$", intro + "I used Hostinger, Render and Vercel for hosting.")
                .set("updatedAt", now), Experience.class);
            states.save(new BootstrapState("internship_hosting_v11", now));
        }
    }


    private void migrateKnownLegacyProfileIdentity(Instant now) {
        PortfolioProfile profile = profiles.findById("owner").orElseGet(() -> initialProfile(now));
        boolean changed = profile.getId() == null;

        if (profile.getGithubUrl() == null || profile.getGithubUrl().isBlank()
                || "https://github.com".equals(profile.getGithubUrl())) {
            profile.setGithubUrl("https://github.com/mufaddalbatti53");
            changed = true;
        }
        if (profile.getLinkedinUrl() == null || profile.getLinkedinUrl().isBlank()
                || "https://linkedin.com".equals(profile.getLinkedinUrl())
                || "https://www.linkedin.com".equals(profile.getLinkedinUrl())) {
            profile.setLinkedinUrl("https://www.linkedin.com/in/mufaddal-tech/");
            changed = true;
        }
        if (profile.getWebsiteUrl() == null || profile.getWebsiteUrl().isBlank()
                || "https://github.io".equals(profile.getWebsiteUrl())) {
            profile.setWebsiteUrl("https://mufaddalbatti53.github.io/MLB-Portfolio/");
            changed = true;
        }
        if (changed) {
            profile.setUpdatedAt(now);
            profiles.save(profile);
        }
    }

    private void backfillLegacyVersions() {
        Query missingVersion = Query.query(Criteria.where("version").exists(false));
        Update initialVersion = new Update().set("version", 0L);
        mongo.updateMulti(missingVersion, initialVersion, Project.class);
        mongo.updateMulti(missingVersion, initialVersion, com.mlb.portfolio.model.BlogPost.class);
        mongo.updateMulti(missingVersion, initialVersion, Experience.class);
    }

    private void correctSeedField(String slug, String field, Object previous, Object replacement) {
        Query original = Query.query(Criteria.where("slug").is(slug).and(field).is(previous));
        mongo.updateFirst(original, new Update().set(field, replacement).set("updatedAt", clock.instant()), Project.class);
    }

    private void correctPublishedCaseStudies() {
        String slug;
        slug = "mlb-full-stack-portfolio";
        correctSeedField(slug, "githubUrl",
            "https://github.com/mufaddalbatti53",
            "https://github.com/mufaddalbatti53/MLB-Portfolio");
        correctSeedField(slug, "keyMetrics",
            List.of("Zero Frontend Frameworks", "HMAC + TTL Rate Limiting", "100% XSS-Safe DOM", "Automated CI/CD"),
            List.of("Owner-managed case studies", "Contact receipts and an owner inbox", "Revocable admin sessions"));
        slug = "complisca-prototype";
        correctSeedField(slug, "title",
            "Complisca Prototype",
            "CompliScan Prototype");
        correctSeedField(slug, "githubUrl",
            "https://github.com/prototype-complisca",
            "https://github.com/mufaddalbatti53/prototype-complisca");
        correctSeedField(slug, "technologies",
            List.of("JavaScript", "Compliance Workflow", "OCR Integration", "Web App"),
            List.of("React", "FastAPI", "SQLAlchemy", "Gemini"));
        correctSeedField(slug, "summary",
            "An end-to-end compliance workflow prototype that turns uploaded documents into OCR-driven checks, alerts, and an approval path.",
            "A prototype for reviewing synthetic AICTE applications. Officers can inspect extracted document fields and review flagged issues before deciding on approval.");
        correctSeedField(slug, "description",
            "A JavaScript-based prototype that connects document upload, OCR extraction, compliance alerts, and officer verification in one workflow.",
            "A React interface and FastAPI backend connect document extraction with an officer review queue.");
        slug = "wgs-order-processing";
        correctSeedField(slug, "githubUrl",
            "https://github.com/WGS-Order-Processing",
            "https://github.com/mufaddalbatti53/WGS-Order-Processing");
        correctSeedField(slug, "liveUrl",
            "https://webgraphicsstudio.in",
            "https://oder.webgraphicsstudio.in/");
        correctSeedField(slug, "summary",
            "A responsive order-management workflow built with HTML, CSS, and JavaScript for a live production website.",
            "A print order moves from production to inspection. When quality staff approve it, billing receives the order and the handoff appears on its timeline.");
        correctSeedField(slug, "architectureOverview",
            "Responsive HTML/CSS/JavaScript client → order form and validation → order-processing workflow → production web deployment at webgraphicsstudio.in.",
            "During my Web Graphics Studio internship I worked on the responsive order interface and form validation. In the order workflow, a passed inspection routes the job to billing. A failed inspection records the reason and sends it back to the production partner.");
        correctSeedField(slug, "architectureFlow",
            List.of("Responsive order interface", "Client-side validation", "Order-processing workflow", "Production web deployment"),
            List.of("Production submits the job", "Quality staff inspect the work", "Pass: release to billing", "Fail: return to partner with a reason"));
        correctSeedField(slug, "keyMetrics",
            List.of("Live Production Deployment", "Responsive Mobile Order Flow", "Vanilla JavaScript UI"),
            List.of("Quality decisions recorded on the order timeline", "Billing receives approved work", "Production partners see why work was returned"));
    }

    private void updatePortfolioCopy(Instant now) {
        correctSeedField("mlb-full-stack-portfolio", "summary",
            "A secure developer portfolio with a custom content-management workflow, recruiter-focused case studies, and production observability.",
            "I built this portfolio with its own content editor. I can publish a case study, read an inquiry and check whether the API is healthy.");
        correctSeedField("mlb-full-stack-portfolio", "description",
            "A full-stack portfolio built without a frontend framework, backed by a protected Spring Boot admin API and MongoDB persistence.",
            "I wrote the browser interface in vanilla JavaScript and the admin API in Spring Boot. MongoDB stores the content I publish.");
        correctSeedField("mlb-full-stack-portfolio", "problemStatement",
            "Static developer portfolios lack dynamic content management, real security hardening, and observability.",
            "I wanted to edit projects without rebuilding the site and give visitors a receipt when they send me a message.");
        correctSeedField("mlb-full-stack-portfolio", "architectureOverview",
            "Vanilla ES6+ frontend on GitHub Pages → Spring Boot 3 on Java 21 via Render → MongoDB Atlas, with HMAC/TTL rate limiting, short-lived Bearer JWT admin authentication, health monitoring, and CI/CD gates.",
            "I serve the frontend from GitHub Pages and run my Java 21 API on Render. I store content in MongoDB Atlas, limit repeated requests and use short-lived sessions for my admin panel. GitHub Actions checks each release.");

        correctSeedField("complisca-prototype", "summary",
            "A prototype for reviewing synthetic AICTE applications. Officers can inspect extracted document fields and review flagged issues before deciding on approval.",
            "I explored how an officer could review a synthetic AICTE application, inspect the extracted fields and decide what needs another look.");
        correctSeedField("complisca-prototype", "description",
            "A React interface and FastAPI backend connect document extraction with an officer review queue.",
            "I connected a React interface to a FastAPI backend so an officer can review extracted document fields in one place.");
        correctSeedField("complisca-prototype", "problemStatement",
            "Manual compliance review can scatter document checks, alerting, and approvals across disconnected steps, making it harder to track what still needs officer verification.",
            "I wanted to see whether a reviewer could trace a flagged issue back to the uploaded document before making a decision.");
        correctSeedField("complisca-prototype", "architectureOverview",
            "Browser upload workflow → OCR extraction → rule-driven compliance checks → alert generation → approval workflow, with officer verification retained as the final human decision point.",
            "I connected uploads, OCR and rule checks to an officer review queue. The prototype flags possible issues. The officer verifies them and makes the final decision.");

        correctSeedField("wgs-order-processing", "summary",
            "A print order moves from production to inspection. When quality staff approve it, billing receives the order and the handoff appears on its timeline.",
            "At Web Graphics Studio, I worked on the screens and validation for print orders as jobs moved from production to quality review.");
        correctSeedField("wgs-order-processing", "description",
            "A lightweight browser application that organizes order intake and processing without introducing a frontend framework dependency.",
            "I contributed to a responsive order-processing interface built with HTML, CSS and JavaScript.");
        correctSeedField("wgs-order-processing", "problemStatement",
            "Order intake and status handling need a responsive workflow that keeps order information organized across desktop and mobile without relying on a heavy frontend framework.",
            "I needed the order forms to work on phones and desktops while keeping each job’s status clear.");

        PortfolioProfile profile = initialProfile(now);
        Criteria owner = Criteria.where("_id").is("owner");
        updateOriginalField(PortfolioProfile.class, owner, "tagline", "Full Stack Developer | Java + Spring Boot & Modern Web Developer", profile.getTagline(), now);
        updateOriginalField(PortfolioProfile.class, Criteria.where("_id").is("owner"), "websiteUrl",
            "https://mufaddalbatti53.github.io/Mufaddal-Portfolio/", profile.getWebsiteUrl(), now);

        Experience internship = initialExperience(now);
        updateOriginalField(Experience.class, Criteria.where("company").is(internship.getCompany()).and("role").is(internship.getRole()), "summary",
            "Developed and maintained responsive web interfaces and structured order-processing workflows for Web Graphics Studio in a remote, part-time engineering workflow.", internship.getSummary(), now);
        updateOriginalField(Experience.class, Criteria.where("company").is(internship.getCompany()).and("role").is(internship.getRole()), "highlights",
            List.of(
                "Developed and maintained responsive web interfaces and structured order-processing workflows, including the WGS Order Processing web application (oder.webgraphicsstudio.in).",
                "Delivered front-end UI/UX components, client-side form validation, and performance optimizations in a remote, part-time engineering workflow."
            ), internship.getHighlights(), now);
    }

    private void polishPublishedCopy(Instant now) {
        correctSeedField("mlb-full-stack-portfolio", "summary",
            "I built this portfolio with its own content editor. I can publish a case study, read an inquiry and check whether the API is healthy.",
            "A full-stack portfolio with a custom editor for publishing case studies, an inbox for contact messages, and API health monitoring.");
        correctSeedField("mlb-full-stack-portfolio", "description",
            "I wrote the browser interface in vanilla JavaScript and the admin API in Spring Boot. MongoDB stores the content I publish.",
            "I built the browser interface in vanilla JavaScript and the admin API in Spring Boot. MongoDB stores the published content.");
        correctSeedField("mlb-full-stack-portfolio", "problemStatement",
            "I wanted to edit projects without rebuilding the site and give visitors a receipt when they send me a message.",
            "The portfolio needed a way to publish updates without a site redeploy and give visitors a reference after sending a message.");
        correctSeedField("mlb-full-stack-portfolio", "architectureOverview",
            "I serve the frontend from GitHub Pages and run my Java 21 API on Render. I store content in MongoDB Atlas, limit repeated requests and use short-lived sessions for my admin panel. GitHub Actions checks each release.",
            "GitHub Pages serves the frontend, Render runs the Java 21 API, and MongoDB Atlas stores the data. Rate limits curb repeated requests, admin sessions are short-lived, and GitHub Actions runs the release checks.");

        correctSeedField("complisca-prototype", "summary",
            "I explored how an officer could review a synthetic AICTE application, inspect the extracted fields and decide what needs another look.",
            "A prototype that helps officers review sample AICTE applications, inspect extracted fields, and follow up on flagged issues.");
        correctSeedField("complisca-prototype", "description",
            "I connected a React interface to a FastAPI backend so an officer can review extracted document fields in one place.",
            "A React interface connects to a FastAPI backend so officers can review extracted document fields in one place.");
        correctSeedField("complisca-prototype", "problemStatement",
            "I wanted to see whether a reviewer could trace a flagged issue back to the uploaded document before making a decision.",
            "Reviewers need to trace flagged issues back to the uploaded documents before making an approval decision.");
        correctSeedField("complisca-prototype", "architectureOverview",
            "I connected uploads, OCR and rule checks to an officer review queue. The prototype flags possible issues. The officer verifies them and makes the final decision.",
            "Uploaded documents go through optical character recognition (OCR) and rule checks. Flagged items appear in a review queue, where an officer verifies the findings and makes the final decision.");

        correctSeedField("wgs-order-processing", "summary",
            "At Web Graphics Studio, I worked on the screens and validation for print orders as jobs moved from production to quality review.",
            "During an internship at Web Graphics Studio, I worked on the forms and validation for tracking print jobs from production through quality review.");
        correctSeedField("wgs-order-processing", "description",
            "I contributed to a responsive order-processing interface built with HTML, CSS and JavaScript.",
            "The order interface uses HTML, CSS, and JavaScript and adapts to phones and desktop screens.");
        correctSeedField("wgs-order-processing", "problemStatement",
            "I needed the order forms to work on phones and desktops while keeping each job’s status clear.",
            "Staff needed order forms that work across screen sizes and make each job’s status easy to find.");
        correctSeedField("wgs-order-processing", "architectureOverview",
            "During my Web Graphics Studio internship I worked on the responsive order interface and form validation. In the order workflow, a passed inspection routes the job to billing. A failed inspection records the reason and sends it back to the production partner.",
            "The order form checks inputs before submission. After inspection, approved jobs go to billing. Jobs that fail inspection go back to the production partner with a reason.");

        updateOriginalField(PortfolioProfile.class, Criteria.where("_id").is("owner"), "tagline",
            "I’m a full-stack developer in Kolkata.", "Full-stack developer based in Kolkata", now);

        Experience internship = initialExperience(now);
        updateOriginalField(Experience.class, Criteria.where("company").is(internship.getCompany()).and("role").is(internship.getRole()), "summary",
            internship.getSummary(), "Remote internship focused on the responsive interface for processing print orders.", now);
        updateOriginalField(Experience.class, Criteria.where("company").is(internship.getCompany()).and("role").is(internship.getRole()), "highlights",
            internship.getHighlights(), List.of(
                "Maintained the screens staff use to enter orders and track their progress.",
                "Built form controls, added client-side validation, and worked on frontend performance."
            ), now);
    }

    private void publishStudentCopy(Instant now) {
        correctSeedField("mlb-full-stack-portfolio", "summary",
            "A full-stack portfolio with a custom editor for publishing case studies, an inbox for contact messages, and API health monitoring.",
            "This site, plus a small CMS I wrote so I can publish case studies, read messages and check API health without redeploying.");
        correctSeedField("mlb-full-stack-portfolio", "problemStatement",
            "The portfolio needed a way to publish updates without a site redeploy and give visitors a reference after sending a message.",
            "I wanted to publish updates without redeploying the site, and give people who message me a reference number.");
        correctSeedField("mlb-full-stack-portfolio", "architectureOverview",
            "GitHub Pages serves the frontend, Render runs the Java 21 API, and MongoDB Atlas stores the data. Rate limits curb repeated requests, admin sessions are short-lived, and GitHub Actions runs the release checks.",
            "The frontend is on GitHub Pages, the Java 21 API runs on Render, and the data lives in MongoDB Atlas. Requests are rate-limited, admin logins expire quickly, and GitHub Actions runs checks before each release.");
        correctSeedField("mlb-full-stack-portfolio", "description",
            "I built the browser interface in vanilla JavaScript and the admin API in Spring Boot. MongoDB stores the published content.",
            "Admin logins had to expire quickly but still be revocable. A plain JWT can't be cancelled once it's issued, so I had to add a way to revoke sessions on the server.");
        correctSeedField("complisca-prototype", "summary",
            "A prototype that helps officers review sample AICTE applications, inspect extracted fields, and follow up on flagged issues.",
            "I built CompliScan for SIH 2026 to help reviewers check flagged issues against uploaded documents.");
        correctSeedField("complisca-prototype", "problemStatement",
            "Reviewers need to trace flagged issues back to the uploaded documents before making an approval decision.",
            "Before approving an application, a reviewer has to trace every flagged issue back to the uploaded document.");
        correctSeedField("complisca-prototype", "architectureOverview",
            "Uploaded documents go through optical character recognition (OCR) and rule checks. Flagged items appear in a review queue, where an officer verifies the findings and makes the final decision.",
            "Documents go through OCR and rule checks. Flagged items land in a review queue, and an officer checks the findings and makes the final call.");
        correctSeedField("complisca-prototype", "description",
            "A React interface connects to a FastAPI backend so officers can review extracted document fields in one place.",
            "OCR output is messy, and a flag is useless if the officer can't see where it came from. Linking each flagged issue back to the exact spot in the uploaded document took the most work.");
        correctSeedField("complisca-prototype", "keyMetrics",
            List.of("End-to-End Upload → OCR Flow", "Automated Compliance Alerts", "Officer Verification Workflow"),
            List.of("End-to-End Upload → OCR Flow", "Automated Compliance Alerts", "Officer Verification Workflow", "Shortlisted in the internal hackathon for SIH 2026"));
        correctSeedField("wgs-order-processing", "summary",
            "During an internship at Web Graphics Studio, I worked on the forms and validation for tracking print jobs from production through quality review.",
            "One of three products I built during my internship at Web Graphics Studio. I was part of a team of three, and I did the forms and validation.");
        correctSeedField("wgs-order-processing", "problemStatement",
            "Staff needed order forms that work across screen sizes and make each job’s status easy to find.",
            "Staff needed a form that fit their screens and showed where each print job stood.");
        correctSeedField("wgs-order-processing", "architectureOverview",
            "The order form checks inputs before submission. After inspection, approved jobs go to billing. Jobs that fail inspection go back to the production partner with a reason.",
            "The form checks the details before an order goes through. Jobs that pass inspection go to billing. The others go back to the production partner with a reason.");
        updateOriginalField(Experience.class, Criteria.where("company").is("Web Graphics Studio").and("role").is("Software Developer Intern"),
            "summary", "Remote internship focused on the responsive interface for processing print orders.",
            "I built three products in six months at Web Graphics Studio.", now);
        updateOriginalField(Experience.class, Criteria.where("company").is("Web Graphics Studio").and("role").is("Software Developer Intern"),
            "highlights", List.of("Maintained the screens staff use to enter orders and track their progress.", "Built form controls, added client-side validation, and worked on frontend performance."),
            List.of("Nazafat is a community website.", "I built the forms and validation for WGS Order Processing as part of a team of three.", "I used the MERN stack for the WGS Payment Tracker.", "I started with AppSheet in my first month, then moved to writing code. I used WordPress for hosting.", "Before this internship I mostly built clones. Working with real clients was hard at first. I had to listen to what they actually needed, and different people wanted different things. My boss helped me get better at it over the months."), now);
        updateOriginalField(Experience.class, Criteria.where("company").is("Web Graphics Studio").and("role").is("Software Developer Intern"),
            "technologies", List.of("HTML5", "CSS3", "JavaScript", "UI/UX", "Web Optimization"),
            List.of("HTML", "CSS", "JavaScript", "MongoDB", "Express", "React", "Node.js"), now);
        updateOriginalField(PortfolioProfile.class, Criteria.where("_id").is("owner"), "tagline",
            "Full-stack developer based in Kolkata", "Third-year B.Tech CSE student at NSEC Kolkata", now);
        Query college = Query.query(Criteria.where("_id").is("owner").and("education").elemMatch(
            Criteria.where("qualification").is("B.Tech (CSE)").and("institution").is("Netaji Subhash Engineering College")));
        mongo.updateFirst(college, new Update().set("education.$.qualification", "B.Tech CSE · 2024 to 2028")
            .set("updatedAt", now), PortfolioProfile.class);
    }

    private void updateOriginalField(Class<?> type, Criteria record, String field, Object original, Object replacement, Instant now) {
        Query exactMatch = Query.query(record.and(field).is(original));
        mongo.updateFirst(exactMatch, new Update().set(field, replacement).set("updatedAt", now), type);
    }

    private void publishProjectScreenshots(Instant now) {
        String shop = "luqmanjee-autocentre";
        if (projects.findBySlug(shop).isEmpty()) {
            upsertCaseStudy(shop, "Luqmanjee Autocentre",
                "A storefront for genuine two-wheeler parts in Kolkata. Riders can browse by brand or category, order parts and track their order.",
                "The shop brings the catalogue, checkout and order tracking together with an admin area for stock, orders and GST invoices.",
                "Riders need to find the right spare part, and the shop needs to keep track of stock and orders.",
                "A React storefront reads the parts catalogue from MongoDB. Customers can order through Razorpay or WhatsApp, and the shop manages fulfilment and invoices in its admin area.",
                List.of("Browse parts by brand or category", "Choose a part and place an order", "Track the order"),
                List.of("Product catalogue", "Order tracking", "GST invoices"),
                List.of("React", "MongoDB", "Tailwind CSS", "Vercel"),
                null, "https://www.luqmanjeeautocentre.in/", 25, now);
        }
        addScreenshot("mlb-full-stack-portfolio", "portfolio", "Portfolio homepage with my portrait and profile", now);
        addScreenshot("complisca-prototype", "compliscan", "CompliScan workload and pendency overview", now);
        addScreenshot("wgs-order-processing", "orders", "WGS order workflow from production to billing", now);
        addScreenshot(shop, "autocentre", "Luqmanjee Autocentre storefront for two-wheeler parts", now);
        String lesson = "Before this internship I mostly built clones. Working with real clients was hard at first. I had to listen to what they actually needed, and different people wanted different things. My boss helped me get better at it over the months.";
        Query internship = Query.query(Criteria.where("company").is("Web Graphics Studio").and("highlights").is(lesson));
        mongo.updateFirst(internship, new Update().set("highlights.$", "Building for clients taught me to listen before I started coding.")
            .set("updatedAt", now), Experience.class);
    }

    private void addScreenshot(String slug, String file, String alt, Instant now) {
        Query withoutImage = Query.query(Criteria.where("slug").is(slug).and("imageUrl").in(null, ""));
        updateScreenshot(withoutImage, file, alt, now);
    }

    private void updateScreenshot(Query targets, String file, String alt, Instant now) {
        String url = "https://mufaddalbatti53.github.io/MLB-Portfolio/assets/work/" + file + ".webp";
        mongo.updateFirst(targets, new Update().set("imageUrl", url).set("imageAlt", alt).set("updatedAt", now), Project.class);
    }

    private void seedCaseStudies(Instant now) {
        upsertCaseStudy(
            "mlb-full-stack-portfolio",
            "MLB Full-Stack Portfolio & Custom CMS",
            "A secure developer portfolio with a custom content-management workflow, recruiter-focused case studies, and production observability.",
            "A full-stack portfolio built without a frontend framework, backed by a protected Spring Boot admin API and MongoDB persistence.",
            "Static developer portfolios lack dynamic content management, real security hardening, and observability.",
            "Vanilla ES6+ frontend on GitHub Pages → Spring Boot 3 on Java 21 via Render → MongoDB Atlas, with HMAC/TTL rate limiting, short-lived Bearer JWT admin authentication, health monitoring, and CI/CD gates.",
            List.of(
                "Vanilla ES6+ browser UI",
                "GitHub Pages HTTPS and browser CSP",
                "Spring Boot 3 REST and admin API",
                "MongoDB Atlas documents and TTL indexes",
                "HMAC rate limiting and revocable Bearer JWT auth",
                "GitHub Actions CI and health monitoring"
            ),
            List.of("Owner-managed case studies", "Contact receipts and an owner inbox", "Revocable admin sessions"),
            List.of("Java 21", "Spring Boot", "MongoDB", "Vanilla JavaScript", "Nginx", "GitHub Actions"),
            "https://github.com/mufaddalbatti53/MLB-Portfolio",
            null,
            5,
            now
        );

        upsertCaseStudy(
            "complisca-prototype",
            "CompliScan Prototype",
            "A prototype for reviewing synthetic AICTE applications. Officers can inspect extracted document fields and review flagged issues before deciding on approval.",
            "A React interface and FastAPI backend connect document extraction with an officer review queue.",
            "Manual compliance review can scatter document checks, alerting, and approvals across disconnected steps, making it harder to track what still needs officer verification.",
            "Browser upload workflow → OCR extraction → rule-driven compliance checks → alert generation → approval workflow, with officer verification retained as the final human decision point.",
            List.of(
                "Document upload",
                "OCR text extraction",
                "Compliance rule checks",
                "Alert generation",
                "Approval workflow",
                "Officer verification"
            ),
            List.of(
                "End-to-End Upload → OCR Flow",
                "Automated Compliance Alerts",
                "Officer Verification Workflow"
            ),
            List.of("React", "FastAPI", "SQLAlchemy", "Gemini"),
            "https://github.com/mufaddalbatti53/prototype-complisca",
            null,
            10,
            now
        );

        upsertCaseStudy(
            "wgs-order-processing",
            "WGS Order Processing",
            "A print order moves from production to inspection. When quality staff approve it, billing receives the order and the handoff appears on its timeline.",
            "A lightweight browser application that organizes order intake and processing without introducing a frontend framework dependency.",
            "Order intake and status handling need a responsive workflow that keeps order information organized across desktop and mobile without relying on a heavy frontend framework.",
            "During my Web Graphics Studio internship I worked on the responsive order interface and form validation. In the order workflow, a passed inspection routes the job to billing. A failed inspection records the reason and sends it back to the production partner.",
            List.of("Production submits the job", "Quality staff inspect the work", "Pass: release to billing", "Fail: return to partner with a reason"),
            List.of("Quality decisions recorded on the order timeline", "Billing receives approved work", "Production partners see why work was returned"),
            List.of("HTML", "CSS", "JavaScript", "Order Management System"),
            "https://github.com/mufaddalbatti53/WGS-Order-Processing",
            "https://oder.webgraphicsstudio.in/",
            20,
            now
        );
    }

    private void upsertCaseStudy(
            String slug,
            String title,
            String summary,
            String description,
            String problemStatement,
            String architectureOverview,
            List<String> architectureFlow,
            List<String> keyMetrics,
            List<String> technologies,
            String githubUrl,
            String liveUrl,
            int defaultOrder,
            Instant now) {
        Project project = projects.findBySlug(slug).orElseGet(Project::new);
        boolean isNew = project.getId() == null;

        project.setSlug(slug);
        project.setTitle(title);
        project.setSummary(summary);
        project.setDescription(description);
        project.setProblemStatement(problemStatement);
        project.setArchitectureOverview(architectureOverview);
        project.setArchitectureFlow(architectureFlow);
        project.setKeyMetrics(keyMetrics);
        project.setTechnologies(technologies);
        project.setGithubUrl(githubUrl);
        project.setLiveUrl(liveUrl);
        if (isNew) {
            project.setPublished(true);
            project.setFeatured(true);
            project.setSortOrder(defaultOrder);
            project.setCreatedAt(now);
        } else if (project.getCreatedAt() == null) {
            project.setCreatedAt(now);
        }
        project.setUpdatedAt(now);
        projects.save(project);
    }

    private void validateSecurityEnvironment() {
        if (adminUsername == null || !adminUsername.matches("[A-Za-z0-9_.-]{3,64}")) {
            throw new IllegalStateException("ADMIN_USERNAME must contain 3–64 safe characters");
        }
        if (adminPasswordHash == null || !BCRYPT.matcher(adminPasswordHash).matches()) {
            throw new IllegalStateException("ADMIN_PASSWORD_HASH must be a complete BCrypt hash");
        }
        int bcryptCost = Integer.parseInt(adminPasswordHash.substring(4, 6));
        if (bcryptCost < 12 || bcryptCost > 16) {
            throw new IllegalStateException("ADMIN_PASSWORD_HASH must use BCrypt cost 12–16");
        }
        if (jwtTtlMinutes < 1 || jwtTtlMinutes > 30) {
            throw new IllegalStateException("JWT_TTL_MINUTES must be between 1 and 30");
        }
        if (signingKey == null
                || signingKey.getBytes(java.nio.charset.StandardCharsets.UTF_8).length < MIN_SIGNING_KEY_BYTES) {
            throw new IllegalStateException("JWT_SECRET must contain at least 32 random bytes");
        }
    }


    private static Experience initialExperience(Instant now) {
        Experience experience = new Experience();
        experience.setRole("Software Developer Intern");
        experience.setCompany("Web Graphics Studio");
        experience.setEmploymentType("Internship · Part-Time");
        experience.setWorkMode("Remote (Work From Home)");
        experience.setLocation("Remote · India");
        experience.setStartDate(LocalDate.parse("2026-01-01"));
        experience.setEndDate(LocalDate.parse("2026-06-30"));
        experience.setCurrent(false);
        experience.setSummary("During my remote internship at Web Graphics Studio, I worked on the responsive interface for processing print orders.");
        experience.setHighlights(List.of(
            "I maintained the screens staff use to enter orders and follow their progress.",
            "I built form controls, added client-side validation and worked on frontend performance."
        ));
        experience.setTechnologies(List.of("HTML5", "CSS3", "JavaScript", "UI/UX", "Web Optimization"));
        experience.setSortOrder(10);
        experience.setPublished(true);
        experience.setCreatedAt(now);
        experience.setUpdatedAt(now);
        return experience;
    }

    private static PortfolioProfile initialProfile(Instant now) {
        PortfolioProfile profile = new PortfolioProfile();
        profile.setFullName("Mufaddal Battiwala");
        profile.setBrand("MLB");
        profile.setTagline("I’m a full-stack developer in Kolkata.");
        profile.setPublicEmail("mufaddal.techpro@gmail.com");
        profile.setPhone("+91 907933526");
        profile.setLocation("Kolkata, India");
        profile.setWebsiteUrl("https://mufaddalbatti53.github.io/MLB-Portfolio/");
        profile.setGithubUrl("https://github.com/mufaddalbatti53");
        profile.setLinkedinUrl("https://www.linkedin.com/in/mufaddal-tech/");
        profile.setInstagramHandle("@mlb1606");
        profile.setEducation(List.of(
            new PortfolioProfile.Education("B.Tech (CSE)", "Netaji Subhash Engineering College", "Kolkata", null),
            new PortfolioProfile.Education("12th Grade", "Maharshi Sandipan Vidhyapeeth Senior Secondary School", "Kota", "81.2%"),
            new PortfolioProfile.Education("10th Grade", "New Haideriya English Senior Secondary School", null, "82.33%")
        ));
        profile.setUpdatedAt(now);
        return profile;
    }
}
