import React, { type FC } from 'react';
import { useLocation } from 'react-router-dom';

import { useUserSettings } from 'hooks/useUserSettings';
import { useBrandingOptions } from 'apps/dashboard/features/branding/api/useBrandingOptions';
import { isJellyHTvPage } from 'apps/legacy/jellyhRoutes';

const CustomCss: FC = () => {
    const { pathname } = useLocation();
    const { data: brandingOptions } = useBrandingOptions();
    const { customCss: userCustomCss, disableCustomCss } = useUserSettings();

    // Custom themes can force the legacy header back on with !important.
    // JellyH screens own their layout; native screens still use these styles.
    if (isJellyHTvPage(pathname)) return null;

    return (
        <>
            {!disableCustomCss && brandingOptions?.CustomCss && (
                <style>
                    {brandingOptions.CustomCss}
                </style>
            )}
            {userCustomCss && (
                <style>
                    {userCustomCss}
                </style>
            )}
        </>
    );
};

export default CustomCss;
