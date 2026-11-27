<?php
/**
 * Plugin Name: Sakuro Panel – Estado del sitio
 * Description: Expone a Sakuro Panel la versión de WordPress, PHP y las actualizaciones pendientes. Solo lectura.
 * Version: 0.1.0
 *
 * Instalación:
 *   1. Copia este archivo en wp-content/mu-plugins/ (crea la carpeta si no existe).
 *   2. Añade en wp-config.php una clave larga y aleatoria, distinta en cada web:
 *        define( 'SAKURO_PANEL_TOKEN', 'pon-aqui-40-caracteres-aleatorios' );
 *   3. Guarda esa misma clave en el campo wp_token de la web en el panel.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_action(
	'rest_api_init',
	function () {
		register_rest_route(
			'sakuro-panel/v1',
			'/status',
			array(
				'methods'             => 'GET',
				'callback'            => 'sakuro_panel_status',
				'permission_callback' => function ( WP_REST_Request $request ) {
					if ( ! defined( 'SAKURO_PANEL_TOKEN' ) || strlen( SAKURO_PANEL_TOKEN ) < 24 ) {
						return false;
					}
					return hash_equals( SAKURO_PANEL_TOKEN, (string) $request->get_header( 'x-sakuro-token' ) );
				},
			)
		);
	}
);

function sakuro_panel_status() {
	require_once ABSPATH . 'wp-admin/includes/plugin.php';
	require_once ABSPATH . 'wp-admin/includes/update.php';

	$plugins        = get_plugins();
	$plugin_updates = array();
	$transient      = get_site_transient( 'update_plugins' );
	if ( ! empty( $transient->response ) ) {
		foreach ( $transient->response as $file => $info ) {
			if ( isset( $plugins[ $file ] ) ) {
				$plugin_updates[] = array(
					'name'    => $plugins[ $file ]['Name'],
					'current' => $plugins[ $file ]['Version'],
					'new'     => isset( $info->new_version ) ? $info->new_version : null,
				);
			}
		}
	}

	$theme_updates = array();
	$transient     = get_site_transient( 'update_themes' );
	if ( ! empty( $transient->response ) ) {
		foreach ( $transient->response as $slug => $info ) {
			$theme           = wp_get_theme( $slug );
			$theme_updates[] = array(
				'name'    => $theme->exists() ? $theme->get( 'Name' ) : $slug,
				'current' => $theme->exists() ? $theme->get( 'Version' ) : null,
				'new'     => isset( $info['new_version'] ) ? $info['new_version'] : null,
			);
		}
	}

	$core_update = null;
	$core        = get_core_updates();
	if ( is_array( $core ) && ! empty( $core[0] ) && 'upgrade' === $core[0]->response ) {
		$core_update = $core[0]->current;
	}

	$theme = wp_get_theme();

	return rest_ensure_response(
		array(
			'wp_version'     => get_bloginfo( 'version' ),
			'core_update'    => $core_update,
			'php_version'    => PHP_VERSION,
			'theme'          => array(
				'name'    => $theme->get( 'Name' ),
				'version' => $theme->get( 'Version' ),
			),
			'active_plugins' => count( (array) get_option( 'active_plugins', array() ) ),
			'plugin_updates' => $plugin_updates,
			'theme_updates'  => $theme_updates,
		)
	);
}
