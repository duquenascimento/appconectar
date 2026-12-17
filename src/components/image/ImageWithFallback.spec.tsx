import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { TamaguiProvider } from 'tamagui';
import config from '../../../tamagui.config';
import { ImageWithFallback } from './ImageWithFallback';

const renderImage = (uri: string | undefined) =>
  render(
    <TamaguiProvider config={config} defaultTheme="light">
      <ImageWithFallback uri={uri} />
    </TamaguiProvider>,
  );

const findImagesWithUri = (root: ReturnType<typeof render>['UNSAFE_root']) =>
  root.findAll((node) => typeof node.type === 'string' && Boolean(node.props.source?.uri));

const findFallbackIcons = (root: ReturnType<typeof render>['UNSAFE_root']) =>
  root.findAll((node) => node.props.name === 'image-outline');

describe('ImageWithFallback', () => {
  it('mostra a imagem quando recebe URL', () => {
    const root = renderImage('https://bucket.example.com/a.jpg').UNSAFE_root;

    expect(findImagesWithUri(root)).not.toHaveLength(0);
    expect(findFallbackIcons(root)).toHaveLength(0);
  });

  it('mostra a imagem padrão quando não recebe URL', () => {
    const root = renderImage(undefined).UNSAFE_root;

    expect(findFallbackIcons(root)).not.toHaveLength(0);
  });

  it('troca pela imagem padrão quando a imagem falha', () => {
    const root = renderImage('https://bucket.example.com/a.jpg').UNSAFE_root;

    fireEvent(findImagesWithUri(root)[0], 'error');

    expect(findImagesWithUri(root)).toHaveLength(0);
    expect(findFallbackIcons(root)).not.toHaveLength(0);
  });
});
