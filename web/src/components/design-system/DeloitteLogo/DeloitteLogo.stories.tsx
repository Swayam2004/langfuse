import React from "react";
import preview from "../../../../.storybook/preview";
import { DeloitteLogo } from "./DeloitteLogo";

type ComponentProps = React.ComponentProps<typeof DeloitteLogo>;
type Height = NonNullable<ComponentProps["height"]>;

const meta = preview.meta({
  component: DeloitteLogo,
});

const allHeights = [24, 32, 40] satisfies Height[];

export const Default = meta.story({
  args: {
    height: 40,
  },
});

export const AllHeights = meta.story({
  render: () => (
    <div className="flex items-end gap-6 p-2">
      {allHeights.map((height) => (
        <div key={height} className="flex flex-col items-center gap-2">
          <DeloitteLogo height={height} />
          <span className="text-muted-foreground text-xs">{height}px</span>
        </div>
      ))}
    </div>
  ),
});
