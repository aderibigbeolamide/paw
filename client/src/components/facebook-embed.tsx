interface FacebookEmbedProps {
  url: string;
  width?: number;
  height?: number;
}

export default function FacebookEmbed({ url, width = 500, height = 400 }: FacebookEmbedProps) {
  if (!url) return null;

  const encodedUrl = encodeURIComponent(url);
  const embedUrl = `https://www.facebook.com/plugins/post.php?href=${encodedUrl}&width=${width}&show_text=true&height=${height}&appId`;

  return (
    <div className="facebook-embed" data-testid="facebook-embed">
      <iframe
        src={embedUrl}
        width={width}
        height={height}
        style={{ border: 'none', overflow: 'hidden' }}
        scrolling="no"
        frameBorder="0"
        allowFullScreen={true}
        allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
        title="Facebook Post"
      />
    </div>
  );
}