/*
    Showcase behaviour for @degreesign/server. Loaded with defer from
    index.html; keep every script rule in this file.
    The demo replays the router contract from this repository. It never claims
    to run the package, which is Node-only, and it contacts no server.
*/
(function () {
    "use strict";

    var pick = function (selector, root) {
        return (root || document).querySelector(selector);
    };

    var pickAll = function (selector, root) {
        return Array.prototype.slice.call((root || document).querySelectorAll(selector));
    };

    var ALLOWED_ORIGIN = "https://degreesign.github.io";
    var BODY_CAP = 10 * 1024 * 1024;

    var view = {
        card: pick("#demo-card"),
        thread: pick("#demo-thread"),
        empty: pick("#demo-empty"),
        status: pick("#demo-status"),
        badge: pick("#demo-badge"),
        count: pick("#demo-count"),
        progress: pick("#demo-progress"),
        scenario: pick("#demo-scenario"),
        origin: pick("#demo-origin"),
        body: pick("#demo-body"),
        send: pick("#demo-send"),
        stop: pick("#demo-stop"),
        reset: pick("#demo-reset")
    };

    var runId = 0;
    var timer = 0;
    var busy = false;

    var setStatus = function (text, kind) {
        view.status.textContent = text;
        view.status.dataset.kind = kind || "";
    };

    var setBusy = function (value) {
        busy = value;
        view.send.disabled = value;
        view.stop.hidden = !value;
        view.scenario.disabled = value;
        view.origin.disabled = value;
        view.body.disabled = value;
        view.card.setAttribute("aria-busy", String(value));
    };

    var json = function (value) {
        return JSON.stringify(value, null, 2);
    };

    var parseBody = function () {
        var raw = view.body.value.trim();
        if (!raw) return { ok: false };
        try {
            var parsed = JSON.parse(raw);
            if (parsed === null || typeof parsed !== "object") return { ok: false };
            return { ok: true, value: parsed };
        } catch (e) {
            return { ok: false };
        }
    };

    /* The documented contract for each scenario. */
    var buildResponse = function (scenario) {
        var withOrigin = view.origin.checked;
        var headers = [
            "Access-Control-Allow-Methods: GET, POST",
            "Access-Control-Allow-Headers: Content-Type"
        ];
        if (withOrigin) headers.unshift("Access-Control-Allow-Origin: " + ALLOWED_ORIGIN);

        var finish = function (code, label, body, note, contentType) {
            if (contentType) headers.push("Content-Type: application/json");
            return {
                code: code,
                label: label,
                headers: headers,
                body: body,
                note: note
            };
        };

        if (scenario === "health") {
            return finish(200, "OK", json({ success: true, status: "ok", uptime: 12.42 }),
                "GET /health matched a registered route and rf wrote the envelope.", true);
        }
        if (scenario === "options") {
            return finish(204, "No Content", "",
                "OPTIONS is answered before the route lookup, so no handler runs.", false);
        }
        if (scenario === "invalid") {
            return finish(400, "Bad Request", json({ success: false, error: "invalid json" }),
                "Content-Type was application/json and the body did not parse, so the request stopped at 400.", true);
        }
        if (scenario === "oversize") {
            return finish(413, "Payload Too Large", json({ success: false, error: "payload too large" }),
                "A 12 MB Content-Length is above the 10 MB cap, so the body is refused before it is read.", true);
        }
        if (scenario === "method" || scenario === "missing") {
            return finish(404, "Not Found", "",
                scenario === "method"
                    ? "POST /test exists, but this request used GET, so the route lookup missed."
                    : "No route is registered for /missing, so the server ended at 404.", false);
        }

        var parsed = parseBody();
        if (!parsed.ok) {
            return finish(400, "Bad Request", json({ success: false, error: "invalid json" }),
                "The echo body did not parse as a JSON object, so the request stopped at 400.", true);
        }
        return finish(200, "OK", json({ success: true, received: parsed.value }),
            "rf built the envelope from the parsed body; success is true because the data has no .e property.", true);
    };

    var requestLines = function (scenario) {
        var lines = [];
        var origin = view.origin.checked ? "Origin: " + ALLOWED_ORIGIN : "Origin: not sent";
        if (scenario === "echo" || scenario === "invalid") {
            lines.push("POST /test");
            lines.push(origin);
            lines.push("Content-Type: application/json");
            lines.push("");
            lines.push(scenario === "invalid" ? "{hello:" : view.body.value.trim());
        } else if (scenario === "health") {
            lines.push("GET /health");
            lines.push(origin);
        } else if (scenario === "method") {
            lines.push("GET /test");
            lines.push(origin);
        } else if (scenario === "options") {
            lines.push("OPTIONS /test");
            lines.push(origin);
        } else if (scenario === "oversize") {
            lines.push("POST /test");
            lines.push(origin);
            lines.push("Content-Length: " + (12 * 1024 * 1024) + " (" + (BODY_CAP / (1024 * 1024)) + " MB cap)");
        } else {
            lines.push("POST /missing");
            lines.push(origin);
        }
        return lines.join("\n");
    };

    var addEntry = function (headline, status, body, note, kind) {
        var entry = document.createElement("article");
        entry.className = "entry " + (kind || "response");
        if (kind === "response") entry.dataset.kind = status.indexOf("2") === 0 ? "ok" : "error";

        var head = document.createElement("div");
        head.className = "entry-head";

        var method = document.createElement("span");
        method.className = "entry-method";
        method.textContent = headline;

        var state = document.createElement("span");
        state.className = "entry-status";
        if (kind === "response" && status.indexOf("2") !== 0) state.dataset.kind = "error";
        state.textContent = status;

        head.appendChild(method);
        head.appendChild(document.createTextNode(kind === "request" ? " · request" : " · response"));
        head.appendChild(state);

        entry.appendChild(head);

        if (body) {
            var code = document.createElement("pre");
            code.className = "entry-code";
            code.textContent = body;
            entry.appendChild(code);
        }

        if (note) {
            var caption = document.createElement("p");
            caption.className = "entry-note";
            caption.textContent = note;
            entry.appendChild(caption);
        }

        view.empty.hidden = true;
        view.thread.appendChild(entry);
        view.thread.scrollTop = view.thread.scrollHeight;
    };

    var paintRequest = function (scenario) {
        var pre = document.createElement("pre");
        pre.className = "entry-code";
        pre.textContent = requestLines(scenario);
        return pre;
    };

    var clearThread = function () {
        for (var entry of pickAll(".entry", view.thread)) entry.remove();
        view.empty.hidden = false;
    };

    var clearTimer = function () {
        window.clearTimeout(timer);
        timer = 0;
    };

    var finish = function (message) {
        clearTimer();
        setBusy(false);
        view.progress.hidden = true;
        view.progress.removeAttribute("value");
        view.card.setAttribute("aria-busy", "false");
        if (message) setStatus(message);
    };

    var stop = function () {
        runId += 1;
        clearTimer();
        setBusy(false);
        view.progress.hidden = true;
        view.progress.removeAttribute("value");
        view.stop.hidden = true;
        view.badge.textContent = "stopped";
        setStatus("Stopped. Reset the demo to clear the transcript.");
    };

    var reset = function () {
        runId += 1;
        clearTimer();
        setBusy(false);
        view.stop.hidden = true;
        view.progress.hidden = true;
        view.progress.value = 0;
        view.count.textContent = "0 of 1";
        view.badge.textContent = "nothing sent";
        view.status.dataset.kind = "";
        clearThread();
        setStatus("Idle. Nothing sent.");
    };

    var render = function (scenario) {
        var response = buildResponse(scenario);
        addEntry("Response", response.code + " " + response.label,
            response.headers.join("\n") + "\n\n" + (response.body || "(no body)"),
            response.note, "response");
        view.badge.textContent = response.code + " " + response.label.toLowerCase();
        view.count.textContent = "1 of 1";
        finish("Finished. " + response.code + " " + response.label + ".");
    };

    var start = function () {
        if (busy) return;
        runId += 1;
        var mine = runId;
        var scenario = view.scenario.value;
        clearThread();
        view.count.textContent = "0 of 1";
        view.progress.hidden = false;
        view.progress.removeAttribute("value");
        setBusy(true);
        view.badge.textContent = "sending";
        setStatus("Dispatching the request through the router contract...");

        var request = document.createElement("article");
        request.className = "entry request";
        var head = document.createElement("div");
        head.className = "entry-head";
        var method = document.createElement("span");
        method.className = "entry-method";
        method.textContent = scenario === "health" ? "GET /health"
            : scenario === "options" ? "OPTIONS /test"
                : scenario === "method" ? "GET /test"
                    : scenario === "missing" ? "POST /missing" : "POST /test";
        var state = document.createElement("span");
        state.className = "entry-status";
        state.textContent = "sent";
        head.appendChild(method);
        head.appendChild(document.createTextNode(" · request"));
        head.appendChild(state);
        request.appendChild(head);
        request.appendChild(paintRequest(scenario));
        view.empty.hidden = true;
        view.thread.appendChild(request);

        timer = window.setTimeout(function () {
            if (mine !== runId) return;
            setStatus("Reading the body and matching the route...");
            timer = window.setTimeout(function () {
                if (mine !== runId) return;
                render(scenario);
            }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 60 : 520);
        }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 40 : 420);
    };

    view.send.addEventListener("click", start);
    view.stop.addEventListener("click", stop);
    view.reset.addEventListener("click", reset);
    view.scenario.addEventListener("change", function () {
        if (busy) return;
        var echo = view.scenario.value === "echo";
        view.body.disabled = !echo;
        view.body.setAttribute("aria-disabled", String(!echo));
    });

    /* Copy buttons, with a file:// fallback. */
    var copyText = function (text) {
        var done = function (ok) {
            for (var button of pickAll("[data-copy]")) {
                if (button.dataset.copy !== text) continue;
                var before = button.textContent;
                button.textContent = ok ? "Copied" : "Copy failed";
                button.disabled = true;
                window.setTimeout(function () {
                    button.textContent = before;
                    button.disabled = false;
                }, 1600);
            }
        };

        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(function () {
                done(true);
            }, function () {
                done(legacyCopy(text));
            });
            return;
        }
        done(legacyCopy(text));
    };

    var legacyCopy = function (text) {
        try {
            var box = document.createElement("textarea");
            box.value = text;
            box.setAttribute("readonly", "");
            box.className = "copy_box";
            document.body.appendChild(box);
            box.select();
            var ok = document.execCommand("copy");
            box.remove();
            return ok;
        } catch (e) {
            return false;
        }
    };

    for (var button of pickAll("[data-copy]")) {
        button.addEventListener("click", function (event) {
            copyText(event.currentTarget.dataset.copy);
        });
    }

    /* Section menu tracking. */
    var links = pickAll(".float-button");
    var menu = pick(".floating-menu");
    var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var activeLink = null;

    var centerMenu = function (link) {
        if (!menu || !link) return;
        var menuRect = menu.getBoundingClientRect();
        var linkRect = link.getBoundingClientRect();
        menu.scrollTo({
            left: linkRect.left - menuRect.left + menu.scrollLeft -
                (menuRect.width - linkRect.width) / 2,
            behavior: reduceMotion ? "auto" : "smooth"
        });
    };

    var setActive = function (target) {
        var link = null;
        for (var item of links) {
            if (item.dataset.target === target) link = item;
        }
        if (!link || link === activeLink) return;
        activeLink = link;
        for (var entry of links) {
            var active = entry === link;
            entry.classList.toggle("is-selected", active);
            if (active) entry.setAttribute("aria-current", "page");
            else entry.removeAttribute("aria-current");
        }
        centerMenu(link);
    };

    var sections = [];
    for (var link of links) {
        var section = document.querySelector(link.dataset.target);
        if (section && section.id !== "top") sections.push(section);
    }

    var onScroll = function () {
        var mark = window.scrollY + window.innerHeight * 0.45;
        var active = "#top";
        for (var section of sections) {
            if (section.offsetTop <= mark) active = "#" + section.id;
        }
        setActive(active);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", function () {
        centerMenu(activeLink);
    });
    for (var link of links) {
        link.addEventListener("click", function (event) {
            setActive(event.currentTarget.dataset.target);
        });
    }
    onScroll();

    /* Reveal on scroll, with a no-observer fallback. */
    var reveals = pickAll(".reveal");
    if ("IntersectionObserver" in window) {
        var observer = new IntersectionObserver(function (entries) {
            for (var entry of entries) {
                if (!entry.isIntersecting) continue;
                entry.target.classList.add("in");
                observer.unobserve(entry.target);
            }
        }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
        for (var item of reveals) observer.observe(item);
    } else {
        for (var item of reveals) item.classList.add("in");
    }
})();
