package com.iflytek.skillhub.domain.system;

/**
 * Shared menu-type constants for the ERP menu tree.
 *
 * <p>The menu table stores the type as a short string so that management
 * consoles can map it onto their own toggle conventions without conversion.
 */
public final class SysMenuType {

    /** Directory: a grouping node that only renders children. */
    public static final String DIRECTORY = "M";

    /** Menu: a routable page. */
    public static final String MENU = "C";

    /** Button: a permission entry that never renders as a route. */
    public static final String BUTTON = "F";

    private SysMenuType() {
    }

    /**
     * Normalizes the requested menu type, falling back to {@code MENU} when the
     * caller did not provide one.
     */
    public static String normalize(String menuType) {
        if (menuType == null || menuType.isBlank()) {
            return MENU;
        }
        return menuType.trim().toUpperCase(java.util.Locale.ROOT);
    }

    /**
     * Tells whether the given type is one of the supported menu types.
     */
    public static boolean isSupported(String menuType) {
        return DIRECTORY.equals(menuType) || MENU.equals(menuType) || BUTTON.equals(menuType);
    }

    /**
     * Tells whether the given type renders as a route (directory or menu).
     * Buttons are excluded because they never own a page.
     */
    public static boolean isRoutable(String menuType) {
        return DIRECTORY.equals(menuType) || MENU.equals(menuType);
    }
}
