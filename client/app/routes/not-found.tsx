import { customElement } from "@yukino.js/lit-jsx";

import "~/components/lottie";
import { BtnLink } from "~/components/ui";
import { LightElement } from "~/lib/light-element";
import { enterOnce } from "~/lib/motion";

@customElement("not-found-page")
export class NotFoundPage extends LightElement {
  override connectedCallback(): void {
    super.connectedCallback();
    document.title = "Yukino Ecomm · Not Found";
  }

  protected override render() {
    return (
      <main class="flex min-h-dvh items-center justify-center bg-surface p-4">
        <div
          ref={(el: Element | undefined) => {
            enterOnce(el, { y: 16, duration: 0.35 });
          }}
          class="w-full max-w-md rounded-xl border border-outline-variant bg-card p-5 text-center shadow-e1 sm:p-8"
        >
          <lottie-anim
            src="/lottie/notfound.lottie"
            loop
            autoplay
            class="mx-auto h-40 w-40"
          ></lottie-anim>
          <h1 class="mt-2 text-headline-medium font-semibold text-on-surface">
            404 · Page not found
          </h1>
          <p class="mt-2 text-body-medium leading-6 text-on-surface-variant">
            Return to Yukino for help with your order or open the Admin Console.
          </p>
          <div class="mt-7 flex flex-wrap justify-center gap-2.5">
            <BtnLink to="/" variant="go">
              Back to chat
            </BtnLink>
            <BtnLink to="/admin">Admin Console</BtnLink>
          </div>
        </div>
      </main>
    );
  }
}
