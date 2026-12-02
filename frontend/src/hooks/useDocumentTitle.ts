import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const APP_NAME = 'WorkSphere';

export const formatDocumentTitle = (pageTitle?: string): string => {
  const trimmed = pageTitle?.trim();
  return trimmed ? `${trimmed} | ${APP_NAME}` : APP_NAME;
};

export const useDocumentTitle = (pageTitle?: string): void => {
  const { pathname } = useLocation();

  useEffect(() => {
    document.title = formatDocumentTitle(pageTitle);
  }, [pageTitle, pathname]);
};
