import { View } from "@tarojs/components";

const paths = {
  like: '<path d="M2 10h4v11H2zM8 10l4-5c1-1 0-4 2-4 2 0 3 3 2 6l-.5 1H20c2 0 3 1 2.5 3l-2 8c-.3 1-1 2-2.5 2H8Z"/>',
  share:
    '<path d="M6 12 18 5M6 12l12 7" stroke="white" stroke-width="3"/><circle cx="5" cy="12" r="4"/><circle cx="18" cy="5" r="4"/><circle cx="18" cy="19" r="4"/>',
  comment:
    '<path d="M12 3C6 3 1 6.5 1 11c0 2.2 1 4 3.3 5.6L2 22l7-3.1c1 .2 2 .3 3 .3 6 0 11-3.6 11-8.2S18 3 12 3Z"/>',
};
export function JournalIcon({ name }: { name: keyof typeof paths }) {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="white">' +
    paths[name] +
    "</svg>";
  return (
    <View aria-hidden className={"journal-icon journal-icon-" + name}>
      <View
        style={{ backgroundImage: 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")' }}
      />
    </View>
  );
}
