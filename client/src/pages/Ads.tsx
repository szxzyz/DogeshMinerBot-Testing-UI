import { useEffect } from 'react';
import { useLocation } from 'wouter';

export default function Ads() {
  const [, setLocation] = useLocation();
  useEffect(() => { setLocation('/?section=ad-watch'); }, [setLocation]);
  return null;
}
