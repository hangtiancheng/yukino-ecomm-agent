import { state } from "@yukino.js/lit-jsx";

import { Btn } from "~/components/ui";
import { errMsg } from "~/lib/api";
import { cn } from "~/lib/cn";
import { Icon } from "~/lib/icons";
import { LightElement } from "~/lib/light-element";

export abstract class DataLoaderElement<T> extends LightElement {
  @state() protected data: T | null = null;
  @state() protected loadError = "";
  @state() protected loading = false;

  private requestId = 0;
  private everLoaded = false;
  protected pageTitle = "Yukino Ecomm";

  override connectedCallback(): void {
    super.connectedCallback();
    document.title = this.pageTitle;
    window.scrollTo(0, 0);
    if (!this.everLoaded) {
      this.everLoaded = true;
      void this.reload();
    }
  }

  protected abstract load(): Promise<T>;

  protected async reload(): Promise<void> {
    const id = ++this.requestId;
    this.loading = true;
    try {
      const data = await this.load();
      if (id !== this.requestId) {
        return;
      }
      this.data = data;
      this.loadError = "";
    } catch (e) {
      if (id !== this.requestId) {
        return;
      }
      this.loadError = errMsg(e);
      this.data = null;
    }
    this.loading = false;
  }

  protected refreshBtn() {
    return (
      <Btn
        onClick={() => {
          void this.reload();
        }}
        disabled={this.loading}
      >
        <Icon
          name="refresh-cw"
          class={cn("h-4 w-4", this.loading && "animate-spin")}
        />
        Refresh
      </Btn>
    );
  }
}
