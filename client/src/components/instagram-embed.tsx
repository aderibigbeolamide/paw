import { useEffect, useRef } from 'react';

interface InstagramEmbedProps {
  url: string;
  width?: number;
}

export default function InstagramEmbed({ url, width = 500 }: InstagramEmbedProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!url || !containerRef.current) return;

    // Extract post ID from Instagram URL
    const postMatch = url.match(/\/p\/([A-Za-z0-9_-]+)/);
    if (!postMatch) return;

    const postId = postMatch[1];
    
    // Create Instagram embed blockquote
    const blockquote = document.createElement('blockquote');
    blockquote.className = 'instagram-media';
    blockquote.setAttribute('data-instgrm-permalink', url);
    blockquote.setAttribute('data-instgrm-version', '14');
    blockquote.style.background = '#FFF';
    blockquote.style.border = '0';
    blockquote.style.borderRadius = '3px';
    blockquote.style.boxShadow = '0 0 1px 0 rgba(0,0,0,0.5),0 1px 10px 0 rgba(0,0,0,0.15)';
    blockquote.style.margin = '1px';
    blockquote.style.maxWidth = `${width}px`;
    blockquote.style.minWidth = '326px';
    blockquote.style.padding = '0';
    blockquote.style.width = '99.375%';
    blockquote.style.width = 'calc(100% - 2px)';

    // Create a link inside blockquote for fallback
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'View this post on Instagram';
    link.style.color = '#c9c8cd';
    link.style.fontFamily = 'Arial,sans-serif';
    link.style.fontSize = '14px';
    link.style.fontStyle = 'normal';
    link.style.fontWeight = 'normal';
    link.style.lineHeight = '17px';
    link.style.textDecoration = 'none';
    
    blockquote.appendChild(link);
    
    // Clear previous content and add new embed
    containerRef.current.innerHTML = '';
    containerRef.current.appendChild(blockquote);

    // Load Instagram embed script
    if (!document.querySelector('script[src*="instagram.com/embed.js"]')) {
      const script = document.createElement('script');
      script.async = true;
      script.src = '//www.instagram.com/embed.js';
      document.body.appendChild(script);
    } else if ((window as any).instgrm) {
      (window as any).instgrm.Embeds.process();
    }
  }, [url, width]);

  if (!url) return null;

  return (
    <div 
      ref={containerRef} 
      className="instagram-embed" 
      data-testid="instagram-embed"
      style={{ maxWidth: `${width}px` }}
    />
  );
}