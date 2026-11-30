import Icons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Platform,
  TouchableOpacity,
  useWindowDimensions,
} from 'react-native';
import { Input, Text, View, XStack } from 'tamagui';
import PageContainer from '../../src/components/box/PageContainer';
import { useBottomMenuInset } from '../../src/components/hooks/useBottomMenuInset';
import DialogComercialInstance from '../../src/components/dialogComercialInstance';
import { DropDownPickerRestaurant } from '../../src/components/input/DropDownPickerRestaurant';
import { HeaderText } from '../../src/components/text/HeaderText';
import { useAuthContext } from '@/src/contexts/auth.context';
import { useRestaurantContext } from '@/src/contexts/restaurant.context';
import CustomAlert from '../../src/components/modais/CustomAlert';
import { getOrders } from '../../src/services/orderService';
import { VersionInfo } from '../../src/utils/VersionApp';
import { OrderHistory } from '../../src/types/IOrder';
import OrderListItem from '../../src/components/card/OrderListItem';

export default function OrdersScreen() {
  const [orders, setOrders] = useState<OrderHistory[]>([]);
  const [filteredOrders, setFilteredOrders] = useState<OrderHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrders, setSelectedOrders] = useState<string[]>([]);
  const [isDownloading, setIsDownloading] = useState(false);
  const { restaurants, selectedRestaurant, saveRestaurant } = useRestaurantContext();
  const [showBlockedModal, setShowBlockedModal] = useState(false);
  const bottomMenuInset = useBottomMenuInset();
  const [showAlertVisible, setShowAlertVisible] = useState(false);
  const [customAlertTitle, setCustomAlertTitle] = useState('');
  const [customAlertMessage, setCustomAlertMessage] = useState('');
  const { width: screenWidth } = useWindowDimensions();
  const isLargeScreen = screenWidth > 800;
  const { logout } = useAuthContext();

  const router = useRouter();

  // OBS: CHAT REMOVIDO TEMPORARIAMENTE

  /* const { unreadMessages, joinChat, getUnreadMessages, isConnected } = useChat();

   useEffect(() => {
    async function handleJoinChat() {
      if (isConnected) {
        const token = await getTokenPayload();
        if (!token || !selectedRestaurant) return;
        const payload: JoinChatPayload = {
          userId: token.id,
          userName: token.name,
          restaurantId: selectedRestaurant.id,
          channelType: 'restaurant',
          channelId: selectedRestaurant.id,
          userType: 'restaurant',
          allChannels: [selectedRestaurant.id],
          channelName: selectedRestaurant.name,
        };

        await joinChat(payload);
        getUnreadMessages({
          channelId: payload.channelId,
          channelType: payload.channelType,
        });
      }
    }

    handleJoinChat();
  }, [joinChat, getUnreadMessages, isConnected, getTokenPayload, selectedRestaurant]); */

  // Só carrega pedidos ao entrar na tela e se restaurante mudar
  useFocusEffect(
    useCallback(() => {
      const loadOrders = async () => {
        if (!selectedRestaurant) {
          return;
        }
        setLoading(true);
        try {
          const fetchedOrders = await getOrders(1, 100, selectedRestaurant.externalId);

          setOrders(fetchedOrders);
          setFilteredOrders(fetchedOrders);
        } catch (error) {
          console.error('Erro ao carregar pedidos:', error);
        } finally {
          setLoading(false);
        }
      };
      loadOrders();
    }, [selectedRestaurant]),
  );

  const handleSearch = (query: string) => {
    setSearchQuery(query);
    const datePartialRegex = /^(\d{1,2})(\/\d{1,2})?(\/\d{1,4})?$/;
    const isDatePartial = datePartialRegex.test(query);
    const fOrders = orders.filter((order) => {
      if (isDatePartial) {
        const [day, month, year] = query.split('/');
        const deliveryDate = order.deliveryDate.split('T')[0];
        const [orderYear, orderMonth, orderDay] = deliveryDate.split('-');
        if (day && !orderDay.startsWith(day)) return false;
        if (month && !orderMonth.startsWith(month)) return false;
        if (year && !orderYear.startsWith(year)) return false;
        return true;
      }
      const matchesId = order.id?.toLowerCase().includes(query.toLowerCase());
      const matchesTotal = order.totalConectar.toString().includes(query);

      const matchesSupplier = order?.supplier?.nomefornecedor
        .toLowerCase()
        .includes(query.toLowerCase());

      return matchesId || matchesTotal || matchesSupplier;
    });

    setFilteredOrders(fOrders);
  };

  const toggleOrderSelection = (orderId: string) => {
    setSelectedOrders((prevSelected: any) => {
      if (prevSelected.includes(orderId)) {
        return prevSelected.filter((id: string) => id !== orderId);
      }
      return [...prevSelected, orderId];
    });
  };

  const handleDownloadSelectedOrders = async () => {
    setIsDownloading(true);
    for (const orderId of selectedOrders) {
      const order: any = orders.find((o) => o.id === orderId);
      if (!order) {
        showAlert('Pedido inválido', 'Não foi possível encontrar o pedido selecionado.');
        continue;
      }

      const { orderDocument, orderInvoices } = order;
      const invoiceUrl = orderInvoices?.filePath?.[0];
      const isValidDocUrl = typeof orderDocument === 'string' && orderDocument.startsWith('http');

      if (!isValidDocUrl && !invoiceUrl) {
        showAlert('Ocorreu um erro ao buscar documentos', 'Por favor, tente novamente mais tarde');
        return;
      }
      if (!isValidDocUrl) {
        showAlert('Documento indisponível', 'O pedido não está disponível para visualização.');
      } else {
        await openUrl(orderDocument);
      }
      if (!invoiceUrl) {
        showAlert(
          'Nota fiscal indisponível',
          'A nota fiscal deste pedido não está disponível para download.',
        );
      } else {
        await openUrl(invoiceUrl);
      }
      await delay(1000);
    }

    setIsDownloading(false);
  };

  const openUrl = async (url: string) => {
    if (!url) return;

    try {
      if (Platform.OS === 'web') {
        window.open(url, '_blank');
      } else {
        await Linking.openURL(url);
      }
    } catch (error) {
      console.error('Erro ao abrir o link:', error);
      showAlert(
        'Erro ao abrir o link',
        'Não foi possível abrir o link do pedido ou da nota fiscal.',
      );
    }
  };

  const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  const showAlert = (title: string, message: string) => {
    setCustomAlertTitle(title);
    setCustomAlertMessage(message);
    setShowAlertVisible(true);
    setIsDownloading(false);
  };

  if (loading) {
    return (
      <PageContainer backgroundColor="white">
        <View flex={1} justifyContent="center" alignItems="center">
          <ActivityIndicator size="large" color="#04BF7B" />
          <Text fontSize={16} marginTop={5} color="gray" textAlign="center" width="90%">
            Carregando histórico de pedidos. Por favor Aguarde...
          </Text>
        </View>
      </PageContainer>
    );
  }

  return (
    <PageContainer backgroundColor="white" hasBottomMenu>
      <CustomAlert
        visible={showAlertVisible}
        title={customAlertTitle}
        message={customAlertMessage}
        onConfirm={() => setShowAlertVisible(false)}
      />
      <HeaderText>Meus Restaurantes</HeaderText>
      <DropDownPickerRestaurant onBeforeChange={() => setLoading(true)} />

      <XStack
        backgroundColor="#FFF"
        borderRadius={20}
        width={isLargeScreen ? '50%' : '92%'}
        marginTop={20}
        alignSelf="center"
        alignItems="center"
      >
        <Icons name="search" size={24} color="#04BF7B" style={{ marginLeft: 15 }} />
        <Input
          width={isLargeScreen ? '67%' : '92%'}
          placeholder="Buscar pedidos..."
          value={searchQuery}
          onChangeText={(text) => {
            setSearchQuery(text);
            handleSearch(text);
          }}
          backgroundColor="transparent"
          borderWidth={0}
          borderColor="transparent"
          fontSize={14}
          color="#000"
          flex={1}
          placeholderTextColor="#888"
        />
      </XStack>

      <TouchableOpacity
        onPress={handleDownloadSelectedOrders}
        disabled={selectedOrders.length === 0 || isDownloading}
        style={{
          width: isLargeScreen ? '50%' : '92%',
          backgroundColor: selectedOrders.length > 0 ? '#04BF7B' : '#ccc',
          paddingVertical: 10,
          paddingHorizontal: 20,
          borderRadius: 5,
          alignItems: 'center',
          alignSelf: 'center',
          marginBottom: 16,
          marginTop: isLargeScreen ? 20 : 15,
          marginHorizontal: 15,
        }}
      >
        {isDownloading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={{ color: '#fff', fontSize: 16, fontWeight: 'bold' }}>
            Baixar Documentos Selecionados
          </Text>
        )}
      </TouchableOpacity>

      <FlatList
        testID="lista-pedidos"
        style={{
          width: isLargeScreen ? '50%' : '92%',
          alignSelf: 'center',
        }}
        data={filteredOrders}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={() => <Text>Nenhum pedido encontrado.</Text>}
        renderItem={({ item }) => (
          <OrderListItem
            item={item}
            isLargeScreen={isLargeScreen}
            selectedOrders={selectedOrders}
            onToggleSelect={toggleOrderSelection}
            onPress={(orderId) => {
              router.push({
                pathname: '/orderDetailsScreen',
                params: { orderId },
              });
            }}
          />
        )}
      />
      <View
        justifyContent="center"
        alignItems="center"
        flexDirection="row"
        gap={10}
        height={50 + bottomMenuInset}
        paddingBottom={bottomMenuInset}
        borderTopWidth={0.4}
        borderTopColor="lightgray"
        backgroundColor="white"
        paddingLeft={20}
        paddingRight={20}
      >
        <View
          onPress={() => router.push('/products')}
          paddingLeft={15}
          paddingRight={15}
          marginVertical={10}
          borderRadius={8}
          flexDirection="column"
          justifyContent="center"
          alignItems="center"
          height={70}
        >
          <Icons name="home" size={20} color="gray" />
          <Text fontSize={12} color="gray">
            Home
          </Text>
        </View>
        <View
          onPress={async () => {
            setLoading(true);
            router.push('/ordersScreen');
          }}
          paddingLeft={15}
          paddingRight={15}
          marginVertical={10}
          borderRadius={8}
          flexWrap="nowrap"
          flexDirection="column"
          justifyContent="center"
          alignItems="center"
          height={70}
        >
          <Icons name="journal" size={20} color="#04BF7B" />
          <Text fontSize={12} color="#04BF7B">
            Meus Pedidos
          </Text>
        </View>
        <View
          onPress={async () => {
            setLoading(true);
            setLoading(false);
            router.push('/userInfo');
          }}
          paddingLeft={15}
          paddingRight={15}
          marginVertical={10}
          borderRadius={8}
          flexWrap="nowrap"
          flexDirection="column"
          justifyContent="center"
          alignItems="center"
          height={70}
        >
          <Icons name="person" size={20} color="gray" />
          <Text fontSize={12} color="gray">
            Perfil
          </Text>
        </View>
        {/* 
          OBS: CHAT REMOVIDO TEMPORARIAMENTE
        */}
        {/* <View
          onPress={() => {
            router.push('/chat');
          }}
          paddingLeft={15}
          paddingRight={15}
          marginVertical={10}
          borderRadius={8}
          flexWrap="nowrap"
          flexDirection="column"
          justifyContent="center"
          alignItems="center"
          height={70}
          position="relative"
        >
          <View position="relative">
            <Icons name="chatbubbles" size={20} color="gray" />

            {unreadMessages > 0 && (
              <View
                position="absolute"
                top={-4}
                right={-10}
                minWidth={16}
                height={16}
                borderRadius={999}
                backgroundColor="#04BF7B"
                justifyContent="center"
                alignItems="center"
                paddingHorizontal={5}
              >
                <Text fontSize={9} color="white" fontWeight="bold">
                  {unreadMessages > 99 ? '99+' : unreadMessages}
                </Text>
              </View>
            )}
          </View>

          <Text fontSize={12} color="gray">
            Chat
          </Text>
        </View> */}
        <View
          onPress={async () => {
            setLoading(true);
            await logout();
          }}
          paddingLeft={15}
          paddingRight={15}
          marginVertical={10}
          borderRadius={8}
          flexWrap="nowrap"
          flexDirection="column"
          justifyContent="center"
          alignItems="center"
          height={70}
        >
          <Icons name="log-out" size={20} color="gray" />
          <Text fontSize={12} color="gray">
            Sair
          </Text>
        </View>
      </View>
      <VersionInfo />
      <DialogComercialInstance
        openModal={showBlockedModal}
        setOpenModal={setShowBlockedModal}
        setRegisterInvalid={setShowBlockedModal}
        rest={restaurants}
        messageText="Este restaurante não está liberado para visualizar pedidos. Entre em contato conosco ou selecione outro restaurante disponível."
        onSelectAvailable={async () => {
          try {
            const availableRestaurant = restaurants.find((r) => !r.registrationReleasedNewApp);

            if (availableRestaurant) {
              setShowBlockedModal(false);
              await saveRestaurant(availableRestaurant);
              setShowBlockedModal(false);
            }
          } catch (error) {
            console.error('Erro ao trocar de restaurante:', error);
          }
        }}
      />
    </PageContainer>
  );
}
