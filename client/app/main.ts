import { DotLottie } from "@lottiefiles/dotlottie-web";
import "./app.css";
import { createRoot, html } from "@yukino.js/lit-jsx";
import { createBrowserRouter } from "@yukino.js/lit-jsx/community";

import "~/components/toast";
import { routes } from "~/routes";

DotLottie.setWasmUrl("/wasm/dotlottie-player.wasm");
void DotLottie.preload();

createBrowserRouter(routes);

const container = document.getElementById("app") ?? document.body;
container.replaceChildren();
const root = createRoot(container);
root.render(html`<route-view></route-view>`);

document.body.appendChild(document.createElement("toast-host"));
