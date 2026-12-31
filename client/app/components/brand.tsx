import { Icon } from "~/lib/icons";

export function Brand() {
  return (
    <span class="inline-flex items-center gap-2.5 text-[18px] font-semibold tracking-tight">
      <span class="grid size-10 place-items-center rounded-md bg-primary-container text-primary">
        <Icon name="cat" class="size-6" />
      </span>
      Yukino Ecomm
    </span>
  );
}

export function YukinoIllustration() {
  return (
    <Icon
      name="cat"
      class="h-28 w-28 text-primary sm:h-36 sm:w-36 [@media(max-height:680px)]:h-20 [@media(max-height:680px)]:w-20"
      strokeWidth={1.5}
    />
  );
}
