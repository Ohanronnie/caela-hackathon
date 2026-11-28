import { EnrichedMarkdownText } from "react-native-enriched-markdown";
import { memo } from "react";

function normalizeMathDelimiters(markdown: string) {
  return markdown
    .split(/(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`)/g)
    .map((part, index) =>
      index % 2
        ? part
        : part
            .replace(
              /\\\[([\s\S]*?)\\\]/g,
              (_, math: string) => `\n\n$$\n${math.trim()}\n$$\n\n`,
            )
            .replace(
              /\\\(([\s\S]*?)\\\)/g,
              (_, math: string) => `$${math.trim()}$`,
            )
            .replace(
              /(\$\$|\$)([\s\S]*?)\1/g,
              (_, delimiter: string, math: string) =>
                delimiter +
                math.replace(/\\{2,}(?=[a-zA-Z]{2,}\b)/g, (slashes) =>
                  slashes.length % 2 === 0 ? "\\" : slashes,
                ) +
                delimiter,
            ),
    )
    .join("");
}

export const ChatMarkdown = memo(function ChatMarkdown({
  children,
  streaming = false,
}: {
  children: string;
  streaming?: boolean;
}) {
  return (
    <EnrichedMarkdownText
      markdown={normalizeMathDelimiters(children)}
      flavor="github"
      streamingAnimation={streaming}
      markdownStyle={{
        paragraph: {
          fontFamily: "Manrope",
          fontSize: 16,
          lineHeight: 26,
          color: "#252522",
        },
        math: {
          fontSize: 21,
          color: "#252522",
          backgroundColor: "#F6F5F8",
          padding: 16,
        },
        inlineMath: { color: "#7848FF" },
      }}
    />
  );
});
